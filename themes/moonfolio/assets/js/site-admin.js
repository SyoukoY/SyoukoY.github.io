/*
 * 主站管理入口：点击「管理」→ 输入密码 → 在本页直接编辑/删除照片。
 * 登录状态由 /api/auth/session 判断；未登录时不显示任何编辑按钮。
 */
(function () {
    'use strict';

    var state = { authenticated: false, categories: [], currentSlug: null, photos: [] };

    function $(id) { return document.getElementById(id); }

    function showError(id, message) {
        var element = $(id);
        if (!element) return;
        element.textContent = message || '';
        element.hidden = !message;
    }

    function pad2(value) { return String(value).padStart(2, '0'); }

    function toLocalInput(value) {
        var match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(value || ''));
        if (!match) return '';
        return match[1] + '-' + match[2] + '-' + match[3] + 'T' + match[4] + ':' + match[5];
    }

    function toPayloadTime(value) {
        var text = String(value || '').trim();
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return text.replace('T', ' ') + ':00';
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(text)) return text.replace('T', ' ').slice(0, 19);
        return text;
    }

    async function api(path, options) {
        options = options || {};
        var headers = Object.assign({}, options.headers || {});
        var body = options.body;
        if (body && typeof body !== 'string') {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }
        var response = await fetch(path, {
            method: options.method || 'GET', headers: headers, body: body, credentials: 'same-origin',
        });
        var data = null;
        try { data = await response.json(); } catch (error) { data = null; }
        if (!response.ok) {
            var message = data && (data.message || (data.errors && data.errors.join('；')));
            var error = new Error(message || ('请求失败（' + response.status + '）'));
            error.status = response.status;
            throw error;
        }
        return data;
    }

    function cardData(card) {
        return {
            slug: card.getAttribute('data-slug'),
            alt: card.getAttribute('data-title') || '',
            category: card.getAttribute('data-category') || '',
            time: card.getAttribute('data-date') || '',
            dateShort: card.getAttribute('data-date-short') || '',
            place: card.getAttribute('data-place') || '',
            featured: (card.getAttribute('data-scope') || '').split(/\s+/).indexOf('featured') !== -1,
        };
    }

    function addEditButtons() {
        if (!state.authenticated) return;
        document.body.classList.add('site-admin-on');
        Array.prototype.forEach.call(document.querySelectorAll('.photo-card'), function (card) {
            if (card.querySelector('.site-admin-card-btn')) return;
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'site-admin-card-btn';
            button.textContent = '编辑';
            button.setAttribute('aria-label', '编辑照片：' + (card.getAttribute('data-title') || '照片'));
            button.addEventListener('click', function (event) {
                event.preventDefault();
                event.stopPropagation();
                openEdit(card);
            });
            card.appendChild(button);
        });
    }

    function fillCategories() {
        var select = $('site-admin-edit-category');
        if (!select) return;
        select.innerHTML = state.categories.map(function (category) {
            return '<option value="' + String(category.key).replace(/"/g, '&quot;') + '">' + String(category.title || category.key).replace(/</g, '&lt;') + '</option>';
        }).join('');
    }

    async function openEdit(card) {
        var data = cardData(card);
        state.currentSlug = data.slug;
        $('site-admin-edit-title').textContent = '编辑：' + data.alt;
        $('site-admin-edit-alt').value = data.alt;
        fillCategories();
        $('site-admin-edit-category').value = data.category;
        $('site-admin-edit-time').value = '';
        $('site-admin-edit-place').value = data.place;
        $('site-admin-edit-featured').checked = data.featured;
        showError('site-admin-edit-error', '');
        var ok = $('site-admin-edit-ok');
        if (ok) ok.hidden = true;
        var dialog = $('site-admin-edit-dialog');
        if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
        // 读取完整照片信息以取得精确的拍摄时间。
        try {
            var result = await api('/api/photos/' + encodeURIComponent(data.slug));
            var photo = result && result.photo;
            if (photo) {
                $('site-admin-edit-time').value = toLocalInput(photo.time);
                $('site-admin-edit-alt').value = photo.alt || data.alt;
                $('site-admin-edit-category').value = photo.category || data.category;
                $('site-admin-edit-place').value = photo.place || '';
                $('site-admin-edit-featured').checked = Boolean(photo.featured);
            }
        } catch (error) {
            showError('site-admin-edit-error', '读取照片信息失败：' + (error.message || String(error)));
        }
    }

    function closeEdit() {
        var dialog = $('site-admin-edit-dialog');
        if (dialog.open) dialog.close(); else dialog.removeAttribute('open');
        state.currentSlug = null;
    }

    async function enableAdmin() {
        state.authenticated = true;
        try {
            var meta = await api('/api/meta');
            state.categories = meta.categories || [];
        } catch (error) {
            state.categories = [];
        }
        fillCategories();
        addEditButtons();
        var hint = $('site-admin-full-link');
        if (hint) hint.hidden = false;
    }

    function bind() {
        var entry = $('site-admin-entry');
        var loginDialog = $('site-admin-login-dialog');
        if (!entry || !loginDialog) return;

        entry.addEventListener('click', function () {
            if (state.authenticated) {
                window.location.href = '/admin/';
                return;
            }
            showError('site-admin-login-error', '');
            if (typeof loginDialog.showModal === 'function') loginDialog.showModal();
            else loginDialog.setAttribute('open', '');
        });

        $('site-admin-login-cancel').addEventListener('click', function () {
            if (loginDialog.open) loginDialog.close(); else loginDialog.removeAttribute('open');
        });

        $('site-admin-login-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            var password = $('site-admin-password').value;
            var submit = loginDialog.querySelector('button[type="submit"]');
            if (submit) submit.disabled = true;
            try {
                await api('/api/auth/login', { method: 'POST', body: { password: password } });
                $('site-admin-password').value = '';
                if (loginDialog.open) loginDialog.close(); else loginDialog.removeAttribute('open');
                await enableAdmin();
            } catch (error) {
                showError('site-admin-login-error', error.message || String(error));
            } finally {
                if (submit) submit.disabled = false;
            }
        });

        $('site-admin-edit-cancel').addEventListener('click', closeEdit);
        $('site-admin-edit-dialog').addEventListener('close', function () { state.currentSlug = null; });

        $('site-admin-edit-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            if (!state.currentSlug) return;
            var submit = $('site-admin-edit-form').querySelector('button[type="submit"]');
            if (submit) submit.disabled = true;
            var payload = {
                alt: $('site-admin-edit-alt').value.trim(),
                category: $('site-admin-edit-category').value,
                time: toPayloadTime($('site-admin-edit-time').value),
                place: $('site-admin-edit-place').value.trim(),
                featured: $('site-admin-edit-featured').checked,
            };
            try {
                await api('/api/photos/' + encodeURIComponent(state.currentSlug), { method: 'PUT', body: payload });
                var ok = $('site-admin-edit-ok');
                if (ok) { ok.textContent = '已保存，正在刷新…'; ok.hidden = false; }
                window.setTimeout(function () { window.location.reload(); }, 400);
            } catch (error) {
                showError('site-admin-edit-error', error.message || String(error));
                if (submit) submit.disabled = false;
            }
        });

        $('site-admin-delete').addEventListener('click', async function () {
            if (!state.currentSlug) return;
            var title = $('site-admin-edit-alt').value.trim() || '这张照片';
            if (!window.confirm('确定删除《' + title + '》吗？此操作不可恢复。')) return;
            var button = $('site-admin-delete');
            button.disabled = true;
            try {
                await api('/api/photos/' + encodeURIComponent(state.currentSlug), { method: 'DELETE' });
                window.location.reload();
            } catch (error) {
                showError('site-admin-edit-error', error.message || String(error));
                button.disabled = false;
            }
        });
    }

    function init() {
        bind();
        var ready = window.__photosReady;
        var start = function () {
            api('/api/auth/session').then(function (session) {
                if (session && session.authenticated) enableAdmin();
            }).catch(function () { /* no site API, stay read-only */ });
        };
        if (ready && typeof ready.then === 'function') ready.then(start, start);
        else start();
    }

    init();
})();
