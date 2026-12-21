(function () {
    'use strict';

    var WIDTHS = [640, 800, 960, 1000, 1200, 1280, 1920, 2560, 3840];
    var MAX_VARIANT_BYTES = 12 * 1024 * 1024;

    var state = {
        meta: { categories: [], locations: [], settings: {}, series: [] },
        photos: [],
        categories: [],
        series: [],
        editingSlug: null,
        editingCategoryKey: null,
        uploadBitmap: null,
        apiAvailable: true,
    };

    var $ = function (id) { return document.getElementById(id); };

    var FIELD_DEFS = [
        { name: 'alt', label: '标题', type: 'text', required: true, maxlength: 200, placeholder: '例如：西湖清晨' },
        { name: 'category', label: '分类', type: 'select', required: true },
        { name: 'time', label: '拍摄时间', type: 'datetime-local', required: true },
        { name: 'location', label: '地区 / 省份', type: 'location' },
        { name: 'place', label: '拍摄地点', type: 'text', maxlength: 120, placeholder: '例如：浙江 · 杭州西湖' },
        { name: 'address', label: '地址（可选）', type: 'text', maxlength: 160 },
        { name: 'lat', label: '纬度（可选）', type: 'text', maxlength: 30, placeholder: '例如 30.2741' },
        { name: 'lng', label: '经度（可选）', type: 'text', maxlength: 30, placeholder: '例如 120.1551' },
        { name: 'camera', label: '相机', type: 'text', maxlength: 80, placeholder: '例如 SONY A7M4' },
        { name: 'lens', label: '镜头', type: 'text', maxlength: 120, placeholder: '例如 24-70mm F2.8' },
        { name: 'focus', label: '焦距 (mm)', type: 'text', maxlength: 20, placeholder: '例如 35' },
        { name: 'aperture', label: '光圈 (f/)', type: 'text', maxlength: 20, placeholder: '例如 8' },
        { name: 'shutter', label: '快门', type: 'text', maxlength: 20, placeholder: '例如 1/125' },
        { name: 'iso', label: 'ISO', type: 'text', maxlength: 20, placeholder: '例如 100' },
        { name: 'featured', label: '设为首页精选', type: 'checkbox' },
        { name: 'seriesKey', label: '所属专题（可选）', type: 'series' },
        { name: 'slug', label: '自定义地址名（可选，仅上传）', type: 'text', maxlength: 64, uploadOnly: true, placeholder: '小写字母、数字、连字符' },
    ];

    function escapeHtml(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    }

    function pad2(value) { return String(value).padStart(2, '0'); }

    function toLocalInput(ms) {
        var date = new Date(ms);
        return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
            + 'T' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
    }

    function formatTimeInput(value) {
        var match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(String(value || ''));
        return match ? match[1] + 'T' + match[2] : '';
    }

    function formatTimePayload(value) {
        var text = String(value || '').trim();
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return text.replace('T', ' ') + ':00';
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(text)) return text.replace('T', ' ').slice(0, 19);
        if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(text)) return text + ':00';
        return text;
    }

    async function api(path, options) {
        options = options || {};
        var headers = Object.assign({}, options.headers || {});
        var body = options.body;
        if (body && !(body instanceof FormData) && typeof body !== 'string') {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }
        var response = await fetch(path, { method: options.method || 'GET', headers: headers, body: body, credentials: 'same-origin' });
        var data = null;
        try { data = await response.json(); } catch (error) { data = null; }
        if (response.status === 401) {
            showLogin();
            throw new Error((data && data.message) || '登录已过期，请重新登录');
        }
        if (!response.ok) {
            var message = data && (data.message || (data.errors && data.errors.join('；')));
            throw new Error(message || ('请求失败（' + response.status + '）'));
        }
        return data;
    }

    function showLogin() {
        $('loading-view').hidden = true;
        $('manager-view').hidden = true;
        $('login-view').hidden = false;
        var password = $('login-password');
        if (password) password.focus();
    }

    async function showManager() {
        $('loading-view').hidden = true;
        $('login-view').hidden = true;
        $('manager-view').hidden = false;
        await Promise.all([loadMeta(), loadPhotos(), loadCategories(), loadSeries()]);
        fillSettings(state.meta.settings || {});
        fillLocationDatalist();
        rebuildPhotoFields();
    }

    function fillLocationDatalist() {
        $('location-options').innerHTML = (state.meta.locations || []).map(function (location) {
            return '<option value="' + escapeHtml(location.name) + '"></option>';
        }).join('');
    }

    function rebuildPhotoFields() {
        buildFields($('upload-fields'), 'upload', { time: toLocalInput(Date.now()), featured: false }, false);
    }

    function buildFields(container, prefix, values, isEdit) {
        container.innerHTML = '';
        values = values || {};
        FIELD_DEFS.forEach(function (def) {
            if (isEdit && def.uploadOnly) return;
            var id = prefix + '-' + def.name;
            var row = document.createElement('div');
            row.className = 'form-row';
            if (def.type === 'checkbox') {
                row.classList.add('form-row--check');
                var wrap = document.createElement('label');
                wrap.className = 'check';
                var box = document.createElement('input');
                box.type = 'checkbox'; box.id = id; box.name = def.name; box.checked = Boolean(values[def.name]);
                wrap.appendChild(box);
                wrap.appendChild(document.createTextNode(' ' + def.label));
                row.appendChild(wrap);
                container.appendChild(row);
                return;
            }
            var label = document.createElement('label');
            label.setAttribute('for', id);
            label.textContent = def.label;
            row.appendChild(label);
            var input;
            if (def.type === 'select' || def.type === 'series') {
                input = document.createElement('select');
                if (def.type === 'series') {
                    var none = document.createElement('option');
                    none.value = '';
                    none.textContent = '不属于任何专题';
                    input.appendChild(none);
                    (state.series || []).forEach(function (item) {
                        var option = document.createElement('option');
                        option.value = item.key;
                        option.textContent = item.title;
                        input.appendChild(option);
                    });
                } else {
                    (state.meta.categories || []).forEach(function (category) {
                        var option = document.createElement('option');
                        option.value = category.key;
                        option.textContent = category.title;
                        input.appendChild(option);
                    });
                }
                if (values[def.name]) input.value = values[def.name];
            } else {
                input = document.createElement('input');
                input.type = def.type === 'location' ? 'text' : def.type;
                if (def.maxlength) input.maxLength = def.maxlength;
                if (def.placeholder) input.placeholder = def.placeholder;
                if (def.type === 'location') input.setAttribute('list', 'location-options');
                if (def.name === 'time') input.value = formatTimeInput(values.time);
                else input.value = values[def.name] == null ? '' : String(values[def.name]);
            }
            input.id = id; input.name = def.name;
            if (def.required) input.required = true;
            row.appendChild(input);
            container.appendChild(row);
        });
    }

    function readFields(container) {
        var out = {};
        FIELD_DEFS.forEach(function (def) {
            var element = container.querySelector('[name="' + def.name + '"]');
            if (!element) return;
            out[def.name] = def.type === 'checkbox' ? element.checked : element.value.trim();
        });
        out.time = formatTimePayload(out.time);
        return out;
    }

    function showGlobalMessage(text, kind) {
        var element = $('global-message');
        element.textContent = text;
        element.className = 'message' + (kind ? ' message--' + kind : '');
        element.hidden = false;
        window.clearTimeout(showGlobalMessage.timer);
        showGlobalMessage.timer = window.setTimeout(function () { element.hidden = true; }, 7000);
    }

    function setStatus(id, text, kind) {
        var element = $(id);
        if (!element) return;
        element.textContent = text || '';
        element.className = 'status' + (kind ? ' status--' + kind : '');
    }

    function photoPayload(photo, extra) {
        return Object.assign({
            alt: photo.alt, category: photo.category, time: photo.time, place: photo.place,
            address: photo.address, location: photo.location, lat: photo.lat, lng: photo.lng,
            camera: photo.camera, lens: photo.lens, focus: photo.focus, iso: photo.iso,
            aperture: photo.aperture, shutter: photo.shutter, featured: Boolean(photo.featured),
            seriesKey: photo.seriesKey || '',
        }, extra || {});
    }

    function savePhoto(slug, payload) {
        return api('/api/photos/' + encodeURIComponent(slug), { method: 'PUT', body: payload });
    }

    async function loadMeta() {
        state.meta = await api('/api/meta');
        state.categories = state.meta.categories || [];
        state.series = state.meta.series || [];
    }

    function toDateInput(value) {
        var text = String(value || '');
        var match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
        return match ? match[1] : '';
    }

    async function loadSeries() {
        var data = await api('/api/series');
        state.series = data.series || [];
        $('series-total').textContent = '共 ' + state.series.length + ' 个';
        var list = $('series-list');
        if (!state.series.length) {
            list.innerHTML = '<p class="muted">还没有专题，先在上面添加一个吧。</p>';
            return;
        }
        list.innerHTML = state.series.map(function (item) {
            return '<article class="category-item" data-key="' + escapeHtml(item.key) + '">'
                + '<div class="category-item__body">'
                + '<h3>' + escapeHtml(item.title) + ' <span class="muted mono">' + escapeHtml(item.key) + '</span></h3>'
                + '<p class="muted">' + escapeHtml(item.subtitle) + '</p>'
                + '<p class="muted">' + escapeHtml(item.description) + '</p>'
                + '<p class="muted mono">排序 ' + item.weight + ' · ' + (item.count || 0) + ' 张照片'
                + (item.coverSlug ? ' · 封面 ' + escapeHtml(item.coverSlug) : '') + '</p>'
                + '</div>'
                + '<div class="photo-item__actions">'
                + '<button class="btn btn-small" type="button" data-action="edit">编辑</button>'
                + '<button class="btn btn-small btn-danger" type="button" data-action="delete">删除</button>'
                + '</div></article>';
        }).join('');
        rebuildPhotoFields();
    }

    async function loadPhotos() {
        var data = await api('/api/photos');
        state.photos = data.photos || [];
        renderPhotos();
    }

    async function loadCategories() {
        var data = await api('/api/categories');
        state.categories = data.categories || [];
        $('category-total').textContent = '共 ' + state.categories.length + ' 类';
        var list = $('category-list');
        if (!state.categories.length) {
            list.innerHTML = '<p class="muted">还没有分类，先在上面添加一个吧。</p>';
            return;
        }
        list.innerHTML = state.categories.map(function (category) {
            var used = state.photos.filter(function (photo) { return photo.category === category.key; }).length;
            return '<article class="category-item" data-key="' + escapeHtml(category.key) + '">'
                + '<div class="category-item__body">'
                + '<h3>' + escapeHtml(category.title) + ' <span class="muted mono">' + escapeHtml(category.key) + '</span></h3>'
                + '<p class="muted">' + escapeHtml(category.enName) + '</p>'
                + '<p class="muted">' + escapeHtml(category.description) + '</p>'
                + '<p class="muted mono">排序 ' + category.weight + ' · ' + used + ' 张照片</p>'
                + '</div>'
                + '<div class="photo-item__actions">'
                + '<button class="btn btn-small" type="button" data-action="edit">编辑</button>'
                + '<button class="btn btn-small btn-danger" type="button" data-action="delete">删除</button>'
                + '</div></article>';
        }).join('');
    }

    function fillSettings(settings) {
        Object.keys(settings).forEach(function (key) {
            var input = $('set-' + key);
            if (input) input.value = settings[key] == null ? '' : String(settings[key]);
        });
    }

    function renderPhotos() {
        var list = $('photo-list');
        var photos = state.photos;
        $('photo-total').textContent = '共 ' + photos.length + ' 张';
        if (!photos.length) {
            list.innerHTML = '<p class="muted">还没有照片，先在上面上传一张吧。</p>';
            return;
        }
        list.innerHTML = photos.map(function (photo) {
            var thumb = (photo.images && (photo.images[640] || photo.images['640'])) || '';
            var subtitle = [photo.categoryTitle, photo.location, photo.dateShort].filter(Boolean).join(' · ');
            return '<article class="photo-item" data-slug="' + escapeHtml(photo.slug) + '">'
                + '<img class="photo-item__thumb" src="' + escapeHtml(thumb) + '" alt="" loading="lazy">'
                + '<div class="photo-item__body"><h3>' + escapeHtml(photo.alt) + '</h3>'
                + '<p class="muted">' + escapeHtml(subtitle) + '</p>'
                + '<p class="muted mono">' + escapeHtml(photo.slug) + '</p></div>'
                + '<div class="photo-item__actions">'
                + '<label class="check"><input type="checkbox" data-action="featured"' + (photo.featured ? ' checked' : '') + '> 精选</label>'
                + '<button class="btn btn-small" type="button" data-action="edit">编辑</button>'
                + '<button class="btn btn-small btn-danger" type="button" data-action="delete">删除</button>'
                + '</div></article>';
        }).join('');
    }

    function openEdit(slug) {
        var photo = state.photos.find(function (item) { return item.slug === slug; });
        if (!photo) return;
        state.editingSlug = slug;
        $('edit-title').textContent = '编辑：' + photo.alt;
        buildFields($('edit-fields'), 'edit', photo, true);
        setStatus('edit-status', '');
        var dialog = $('edit-dialog');
        if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    }

    function closeEdit() {
        var dialog = $('edit-dialog');
        if (dialog.open) dialog.close(); else dialog.removeAttribute('open');
        state.editingSlug = null;
    }

    function openCategoryEdit(key) {
        var category = state.categories.find(function (item) { return item.key === key; });
        if (!category) return;
        state.editingCategoryKey = key;
        $('edit-cat-key').value = category.key;
        $('edit-cat-title').value = category.title || '';
        $('edit-cat-en').value = category.enName || '';
        $('edit-cat-weight').value = String(category.weight || 0);
        $('edit-cat-desc').value = category.description || '';
        setStatus('category-edit-status', '');
        var dialog = $('category-dialog');
        if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    }

    function closeCategoryEdit() {
        var dialog = $('category-dialog');
        if (dialog.open) dialog.close(); else dialog.removeAttribute('open');
        state.editingCategoryKey = null;
    }

    async function sha256Hex(buffer) {
        var digest = await crypto.subtle.digest('SHA-256', buffer);
        return Array.from(new Uint8Array(digest)).map(function (byte) { return byte.toString(16).padStart(2, '0'); }).join('');
    }

    async function makeVariants(bitmap, prefix) {
        var variants = [];
        var label = prefix || '';
        for (var index = 0; index < WIDTHS.length; index += 1) {
            var width = WIDTHS[index];
            setStatus('upload-status', label + '正在生成 ' + width + 'px 展示图（' + (index + 1) + '/' + WIDTHS.length + '）…');
            await new Promise(function (resolve) { window.setTimeout(resolve, 0); });
            var height = Math.max(1, Math.round(bitmap.height * (width / bitmap.width)));
            var canvas = document.createElement('canvas');
            canvas.width = width; canvas.height = height;
            var context = canvas.getContext('2d');
            context.imageSmoothingEnabled = true;
            context.imageSmoothingQuality = 'high';
            context.drawImage(bitmap, 0, 0, width, height);
            var quality = width <= 1280 ? 0.82 : (width <= 1920 ? 0.88 : 0.9);
            var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/webp', quality); });
            canvas.width = 0; canvas.height = 0;
            if (!blob) throw new Error('浏览器无法生成 WebP，请使用新版 Chrome 或 Edge');
            if (blob.size > MAX_VARIANT_BYTES) throw new Error(width + 'px 展示图超过 12MB，请先压缩原图');
            variants.push({ width: width, blob: blob });
        }
        return variants;
    }

    function resetUploadForm() {
        $('upload-form').reset();
        $('upload-preview').hidden = true;
        $('upload-preview').innerHTML = '';
        state.uploadBitmap = null;
        rebuildPhotoFields();
        setStatus('upload-status', '');
    }

    function fileTitle(file) {
        return file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    }

    function bindUpload() {
        var fileInput = $('upload-file');
        fileInput.addEventListener('change', function () {
            var files = Array.prototype.slice.call(fileInput.files || []);
            var preview = $('upload-preview');
            state.uploadBitmap = null;
            if (!files.length) { preview.hidden = true; preview.innerHTML = ''; return; }
            var fields = $('upload-fields');
            var title = fields.querySelector('[name="alt"]');
            if (files.length === 1) {
                if (title && !title.value) title.value = fileTitle(files[0]);
                var time = fields.querySelector('[name="time"]');
                if (time && !time.value) time.value = toLocalInput(files[0].lastModified || Date.now());
            }
            preview.hidden = false;
            preview.innerHTML = '<img alt="预览"><span class="muted" id="upload-dim">'
                + (files.length > 1 ? '已选择 ' + files.length + ' 张照片（标题将使用文件名）' : '正在读取图片…')
                + '</span>';
            if (files.length === 1) {
                preview.querySelector('img').src = URL.createObjectURL(files[0]);
                createImageBitmap(files[0], { imageOrientation: 'from-image' }).then(function (bitmap) {
                    state.uploadBitmap = bitmap;
                    var dim = $('upload-dim');
                    if (dim) dim.textContent = bitmap.width + ' × ' + bitmap.height + ' px';
                }).catch(function (error) {
                    state.uploadBitmap = null;
                    var dim = $('upload-dim');
                    if (dim) dim.textContent = '无法读取这张图片：' + (error && error.message ? error.message : error);
                });
            } else {
                preview.querySelector('img').hidden = true;
            }
        });

        $('upload-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            var files = Array.prototype.slice.call(fileInput.files || []);
            if (!files.length) { setStatus('upload-status', '请先选择照片', 'error'); return; }
            var fields = readFields($('upload-fields'));
            if (!fields.category) { setStatus('upload-status', '请选择分类', 'error'); return; }
            if (files.length === 1 && !fields.alt) { setStatus('upload-status', '请填写标题', 'error'); return; }
            var submit = $('upload-submit');
            submit.disabled = true;
            var succeeded = [];
            var failed = [];
            try {
                for (var index = 0; index < files.length; index += 1) {
                    var file = files[index];
                    var prefix = '[' + (index + 1) + '/' + files.length + '] ';
                    try {
                        setStatus('upload-status', prefix + '正在读取《' + fileTitle(file) + '》…');
                        var bitmap = (files.length === 1 && state.uploadBitmap)
                            ? state.uploadBitmap
                            : await createImageBitmap(file, { imageOrientation: 'from-image' });
                        var sourceHash = await sha256Hex(await file.arrayBuffer());
                        var variants = await makeVariants(bitmap, prefix);
                        var meta = {
                            alt: files.length > 1 ? fileTitle(file) : fields.alt,
                            category: fields.category,
                            time: files.length > 1 ? toLocalInput(file.lastModified || Date.now()) : fields.time,
                            place: fields.place,
                            address: fields.address,
                            location: fields.location,
                            lat: fields.lat,
                            lng: fields.lng,
                            camera: fields.camera,
                            lens: fields.lens,
                            focus: fields.focus,
                            aperture: fields.aperture,
                            shutter: fields.shutter,
                            iso: fields.iso,
                            featured: Boolean(fields.featured),
                            seriesKey: fields.seriesKey || '',
                            width: bitmap.width, height: bitmap.height,
                            hash: sourceHash.slice(0, 8), sourceHash: sourceHash,
                            filename: file.name,
                        };
                        if (files.length === 1 && fields.slug) meta.slug = fields.slug;
                        var formData = new FormData();
                        formData.append('meta', JSON.stringify(meta));
                        variants.forEach(function (variant) {
                            formData.append('w_' + variant.width, new File([variant.blob], 'w_' + variant.width + '.webp', { type: 'image/webp' }));
                        });
                        setStatus('upload-status', prefix + '正在上传《' + meta.alt + '》的 ' + variants.length + ' 个尺寸…');
                        var result = await api('/api/photos', { method: 'POST', body: formData });
                        succeeded.push((result && result.photo && result.photo.alt) || meta.alt);
                        bitmap.close && bitmap.close();
                    } catch (error) {
                        failed.push(file.name + '（' + (error && error.message ? error.message : String(error)) + '）');
                    }
                }
                resetUploadForm();
                await Promise.all([loadPhotos(), loadCategories(), loadMeta()]);
                rebuildPhotoFields();
                fillLocationDatalist();
                var message = '成功发布 ' + succeeded.length + ' 张';
                if (failed.length) message += '，失败 ' + failed.length + ' 张：' + failed.join('；');
                showGlobalMessage(message, failed.length ? 'error' : 'success');
                setStatus('upload-status', '', '');
            } catch (error) {
                setStatus('upload-status', error && error.message ? error.message : String(error), 'error');
            } finally { submit.disabled = false; }
        });
    }

    function bindPhotoList() {
        $('photo-list').addEventListener('change', async function (event) {
            var target = event.target;
            if (!target || target.getAttribute('data-action') !== 'featured') return;
            var article = target.closest('.photo-item');
            var slug = article && article.getAttribute('data-slug');
            var photo = state.photos.find(function (item) { return item.slug === slug; });
            if (!photo) return;
            target.disabled = true;
            try {
                await savePhoto(slug, photoPayload(photo, { featured: target.checked }));
                photo.featured = target.checked;
                showGlobalMessage('已更新《' + photo.alt + '》的精选状态。', 'success');
            } catch (error) {
                target.checked = !target.checked;
                showGlobalMessage(error.message || String(error), 'error');
            } finally { target.disabled = false; }
        });
        $('photo-list').addEventListener('click', async function (event) {
            var button = event.target.closest('[data-action="edit"], [data-action="delete"]');
            if (!button) return;
            var article = button.closest('.photo-item');
            var slug = article && article.getAttribute('data-slug');
            var photo = state.photos.find(function (item) { return item.slug === slug; });
            if (!photo) return;
            if (button.getAttribute('data-action') === 'edit') { openEdit(slug); return; }
            if (!window.confirm('确定删除《' + photo.alt + '》吗？\n\n删除后网站会立即移除这张照片，且无法恢复。')) return;
            button.disabled = true;
            try {
                await api('/api/photos/' + encodeURIComponent(slug), { method: 'DELETE' });
                await Promise.all([loadPhotos(), loadCategories()]);
                showGlobalMessage('已删除《' + photo.alt + '》。', 'success');
            } catch (error) {
                button.disabled = false;
                showGlobalMessage(error.message || String(error), 'error');
            }
        });
    }

    function bindCategories() {
        $('category-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            var submit = $('cat-submit');
            submit.disabled = true;
            var input = {};
            ['key', 'title', 'enName', 'weight', 'description'].forEach(function (name) {
                var element = $('category-form').querySelector('[name="' + name + '"]');
                input[name] = element ? element.value.trim() : '';
            });
            try {
                await api('/api/categories', { method: 'POST', body: input });
                $('category-form').reset();
                await Promise.all([loadCategories(), loadMeta()]);
                rebuildPhotoFields();
                showGlobalMessage('分类「' + input.title + '」已添加。', 'success');
                setStatus('cat-status', '');
            } catch (error) {
                setStatus('cat-status', error.message || String(error), 'error');
            } finally { submit.disabled = false; }
        });

        $('category-list').addEventListener('click', async function (event) {
            var button = event.target.closest('[data-action="edit"], [data-action="delete"]');
            if (!button) return;
            var article = button.closest('.category-item');
            var key = article && article.getAttribute('data-key');
            var category = state.categories.find(function (item) { return item.key === key; });
            if (!category) return;
            if (button.getAttribute('data-action') === 'edit') { openCategoryEdit(key); return; }
            if (!window.confirm('确定删除分类「' + category.title + '」吗？')) return;
            button.disabled = true;
            try {
                await api('/api/categories/' + encodeURIComponent(key), { method: 'DELETE' });
                await Promise.all([loadCategories(), loadMeta()]);
                rebuildPhotoFields();
                showGlobalMessage('分类「' + category.title + '」已删除。', 'success');
            } catch (error) {
                button.disabled = false;
                showGlobalMessage(error.message || String(error), 'error');
            }
        });

        $('category-dialog-close').addEventListener('click', closeCategoryEdit);
        $('category-edit-cancel').addEventListener('click', closeCategoryEdit);
        $('category-dialog').addEventListener('close', function () { state.editingCategoryKey = null; });
        $('category-edit-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            if (!state.editingCategoryKey) return;
            var submit = $('category-edit-submit');
            submit.disabled = true;
            var payload = {
                title: $('edit-cat-title').value.trim(),
                enName: $('edit-cat-en').value.trim(),
                weight: Number($('edit-cat-weight').value),
                description: $('edit-cat-desc').value.trim(),
            };
            try {
                await api('/api/categories/' + encodeURIComponent(state.editingCategoryKey), { method: 'PUT', body: payload });
                closeCategoryEdit();
                await Promise.all([loadCategories(), loadMeta(), loadPhotos()]);
                rebuildPhotoFields();
                showGlobalMessage('分类已更新。刷新网站即可看到。', 'success');
            } catch (error) {
                setStatus('category-edit-status', error.message || String(error), 'error');
            } finally { submit.disabled = false; }
        });
    }

    async function loadStats() {
        try {
            var data = await api('/api/stats');
            $('stat-total').textContent = String(data.total || 0);
            $('stat-days').textContent = String(data.days || 0);
            var top = (data.byPath && data.byPath[0]) || null;
            $('stat-top').textContent = top ? top.path : '—';

            var byDay = data.byDay || {};
            var dayKeys = Object.keys(byDay).sort().reverse().slice(0, 14);
            var max = dayKeys.reduce(function (m, key) { return Math.max(m, byDay[key]); }, 0) || 1;
            $('stats-days').innerHTML = dayKeys.length
                ? dayKeys.map(function (day) {
                    var width = Math.round((byDay[day] / max) * 100);
                    return '<div class="stats-bar-row"><span class="stats-bar-label">' + escapeHtml(day) + '</span>'
                        + '<span class="stats-bar-track"><span class="stats-bar-fill" style="width:' + width + '%"></span></span>'
                        + '<span class="stats-bar-value">' + byDay[day] + '</span></div>';
                }).join('')
                : '<p class="muted">还没有统计数据。</p>';

            $('stats-paths').innerHTML = (data.byPath || []).length
                ? data.byPath.map(function (item) {
                    return '<div class="stats-path-row"><span>' + escapeHtml(item.path) + '</span><strong>' + item.count + '</strong></div>';
                }).join('')
                : '<p class="muted">还没有统计数据。</p>';
        } catch (error) {
            showGlobalMessage(error.message || String(error), 'error');
        }
    }

    function openSeriesEdit(key) {
        var item = state.series.find(function (entry) { return entry.key === key; });
        if (!item) return;
        state.editingSeriesKey = key;
        $('edit-series-key').value = item.key;
        $('edit-series-title').value = item.title || '';
        $('edit-series-subtitle').value = item.subtitle || '';
        $('edit-series-cover').value = item.coverSlug || '';
        $('edit-series-weight').value = String(item.weight || 0);
        $('edit-series-published').value = toDateInput(item.published);
        $('edit-series-desc').value = item.description || '';
        setStatus('series-edit-status', '');
        var dialog = $('series-dialog');
        if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    }

    function closeSeriesEdit() {
        var dialog = $('series-dialog');
        if (dialog.open) dialog.close(); else dialog.removeAttribute('open');
        state.editingSeriesKey = null;
    }

    function bindSeries() {
        $('series-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            var submit = $('series-submit');
            submit.disabled = true;
            var input = {};
            ['key', 'title', 'subtitle', 'coverSlug', 'weight', 'description', 'published'].forEach(function (name) {
                var element = $('series-form').querySelector('[name="' + name + '"]');
                input[name] = element ? element.value.trim() : '';
            });
            if (input.published) input.published = input.published + 'T00:00:00+08:00';
            try {
                await api('/api/series', { method: 'POST', body: input });
                $('series-form').reset();
                await Promise.all([loadSeries(), loadMeta()]);
                showGlobalMessage('专题「' + input.title + '」已添加。', 'success');
                setStatus('series-status', '');
            } catch (error) {
                setStatus('series-status', error.message || String(error), 'error');
            } finally { submit.disabled = false; }
        });

        $('series-list').addEventListener('click', async function (event) {
            var button = event.target.closest('[data-action="edit"], [data-action="delete"]');
            if (!button) return;
            var article = button.closest('.category-item');
            var key = article && article.getAttribute('data-key');
            var item = state.series.find(function (entry) { return entry.key === key; });
            if (!item) return;
            if (button.getAttribute('data-action') === 'edit') { openSeriesEdit(key); return; }
            if (!window.confirm('确定删除专题「' + item.title + '」吗？')) return;
            button.disabled = true;
            try {
                await api('/api/series/' + encodeURIComponent(key), { method: 'DELETE' });
                await Promise.all([loadSeries(), loadMeta()]);
                showGlobalMessage('专题「' + item.title + '」已删除。', 'success');
            } catch (error) {
                button.disabled = false;
                showGlobalMessage(error.message || String(error), 'error');
            }
        });

        $('series-dialog-close').addEventListener('click', closeSeriesEdit);
        $('series-edit-cancel').addEventListener('click', closeSeriesEdit);
        $('series-dialog').addEventListener('close', function () { state.editingSeriesKey = null; });
        $('series-edit-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            if (!state.editingSeriesKey) return;
            var submit = $('series-edit-submit');
            submit.disabled = true;
            var payload = {
                title: $('edit-series-title').value.trim(),
                subtitle: $('edit-series-subtitle').value.trim(),
                coverSlug: $('edit-series-cover').value.trim(),
                weight: Number($('edit-series-weight').value),
                description: $('edit-series-desc').value.trim(),
                published: $('edit-series-published').value ? $('edit-series-published').value + 'T00:00:00+08:00' : '',
            };
            try {
                await api('/api/series/' + encodeURIComponent(state.editingSeriesKey), { method: 'PUT', body: payload });
                closeSeriesEdit();
                await Promise.all([loadSeries(), loadMeta(), loadPhotos()]);
                showGlobalMessage('专题已更新。刷新网站即可看到。', 'success');
            } catch (error) {
                setStatus('series-edit-status', error.message || String(error), 'error');
            } finally { submit.disabled = false; }
        });
    }

    function bindSettings() {
        $('site-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            var submit = $('site-submit');
            submit.disabled = true;
            var payload = {};
            Array.prototype.forEach.call($('site-form').querySelectorAll('[name]'), function (input) {
                payload[input.name] = input.value;
            });
            try {
                var data = await api('/api/settings', { method: 'PUT', body: payload });
                state.meta.settings = data.settings || {};
                setStatus('site-status', '已保存', 'success');
                showGlobalMessage('网站文字已保存。刷新网站即可看到。', 'success');
            } catch (error) {
                setStatus('site-status', error.message || String(error), 'error');
            } finally { submit.disabled = false; }
        });
    }

    function bindTabs() {
        Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
            tab.addEventListener('click', function () {
                Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (item) {
                    var active = item === tab;
                    item.classList.toggle('is-active', active);
                    item.setAttribute('aria-selected', active ? 'true' : 'false');
                });
                Array.prototype.forEach.call(document.querySelectorAll('.tab-panel'), function (panel) {
                    panel.hidden = panel.getAttribute('data-panel') !== tab.getAttribute('data-tab');
                });
                if (tab.getAttribute('data-tab') === 'stats') loadStats();
            });
        });
    }

    function bindAuth() {
        $('login-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            var message = $('login-message');
            message.hidden = true;
            var submit = $('login-submit');
            submit.disabled = true;
            try {
                await api('/api/auth/login', { method: 'POST', body: { password: $('login-password').value } });
                $('login-password').value = '';
                await showManager();
            } catch (error) {
                message.textContent = error.message || String(error);
                message.hidden = false;
            } finally { submit.disabled = false; }
        });
        $('logout-btn').addEventListener('click', async function () {
            try { await api('/api/auth/logout', { method: 'POST' }); } catch (error) { /* ignore */ }
            state.photos = [];
            showLogin();
            showGlobalMessage('已退出登录。', 'success');
        });
    }

    function bindEdit() {
        $('edit-close').addEventListener('click', closeEdit);
        $('edit-cancel').addEventListener('click', closeEdit);
        $('edit-dialog').addEventListener('close', function () { state.editingSlug = null; });
        $('edit-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            if (!state.editingSlug) return;
            var photo = state.photos.find(function (item) { return item.slug === state.editingSlug; });
            if (!photo) return;
            var submit = $('edit-submit');
            submit.disabled = true;
            try {
                var fields = readFields($('edit-fields'));
                await savePhoto(state.editingSlug, photoPayload(photo, fields));
                closeEdit();
                await Promise.all([loadPhotos(), loadCategories()]);
                showGlobalMessage('修改已保存。', 'success');
            } catch (error) {
                setStatus('edit-status', error.message || String(error), 'error');
            } finally { submit.disabled = false; }
        });
    }

    async function init() {
        try { state.meta = await api('/api/meta'); } catch (error) {
            state.apiAvailable = false;
            state.meta = { categories: [], locations: [], settings: {} };
        }
        state.categories = state.meta.categories || [];
        state.series = state.meta.series || [];
        fillLocationDatalist();
        rebuildPhotoFields();
        bindUpload(); bindPhotoList(); bindCategories(); bindSeries(); bindSettings(); bindTabs(); bindAuth(); bindEdit();

        if (!state.apiAvailable) {
            showLogin();
            var message = $('login-message');
            message.textContent = '无法连接管理接口：请确认你是在 Cloudflare 主站或本地预览服务打开的此页面。';
            message.hidden = false;
            return;
        }
        try {
            var session = await api('/api/auth/session');
            if (session && session.authenticated) await showManager(); else showLogin();
        } catch (error) { showLogin(); }
    }

    init();
})();
