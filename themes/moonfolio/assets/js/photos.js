/*
 * 从 /api/photos 读取照片数据并覆盖服务端渲染的照片区域。
 * 读取失败时保留 Hugo 用 data/photos/*.toml 渲染的静态兜底内容。
 */
(function () {
    'use strict';

    var API_PATH = '/api/photos';
    var FALLBACK_API = 'https://yueqiu-photo.pages.dev/api/photos';
    var PRIMARY_ORIGIN = 'https://yueqiu-photo.pages.dev';
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function esc(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    }

    function imageUrl(photo, width) {
        if (!photo || !photo.images) return '';
        return photo.images[width] || photo.images[String(width)] || '';
    }

    function srcset(photo, widths) {
        return widths.map(function (width) {
            return imageUrl(photo, width) + ' ' + width + 'w';
        }).join(', ');
    }

    function byCategory(photos, key) {
        return photos.filter(function (photo) { return photo.category === key; });
    }

    function uniqueYears(photos) {
        var years = [];
        photos.forEach(function (photo) {
            if (photo.year && years.indexOf(photo.year) === -1) years.push(photo.year);
        });
        return years.sort(function (a, b) { return Number(b) - Number(a); });
    }

    function locationGroups(photos) {
        var map = {};
        photos.forEach(function (photo) {
            if (!photo.location || !photo.locationSlug) return;
            if (!map[photo.locationSlug]) {
                map[photo.locationSlug] = { slug: photo.locationSlug, name: photo.location, count: 0, cover: photo };
            }
            map[photo.locationSlug].count += 1;
        });
        return Object.keys(map).map(function (key) { return map[key]; }).sort(function (a, b) {
            return b.count - a.count || String(a.name).localeCompare(String(b.name), 'zh');
        });
    }

    function photoCard(photo) {
        var title = photo.alt || '未命名作品';
        var metaParts = [];
        if (photo.location) metaParts.push(photo.location);
        if (photo.dateShort) metaParts.push(photo.dateShort);
        var ariaLabel = '查看作品：' + title + (photo.location ? '，' + photo.location : '')
            + (photo.dateLabel ? '，' + photo.dateLabel : '');
        return '<button class="photo-card reveal-card" type="button"'
            + ' data-slug="' + esc(photo.slug) + '"'
            + ' data-title="' + esc(title) + '"'
            + ' data-category="' + esc(photo.category) + '"'
            + ' data-category-title="' + esc(photo.categoryTitle) + '"'
            + ' data-category-url="' + esc(photo.categoryUrl) + '"'
            + ' data-year="' + esc(photo.year) + '"'
            + ' data-location="' + esc(photo.locationSlug) + '"'
            + ' data-location-name="' + esc(photo.location) + '"'
            + ' data-scope="' + esc(photo.scope) + '"'
            + ' data-date="' + esc(photo.dateLabel) + '"'
            + ' data-date-short="' + esc(photo.dateShort) + '"'
            + ' data-place="' + esc(photo.place) + '"'
            + ' data-camera="' + esc(photo.camera) + '"'
            + ' data-lens="' + esc(photo.lens) + '"'
            + ' data-aperture="' + esc(photo.aperture) + '"'
            + ' data-shutter="' + esc(photo.shutter) + '"'
            + ' data-iso="' + esc(photo.iso) + '"'
            + ' data-focal="' + esc(photo.focus) + '"'
            + ' data-full="' + esc(imageUrl(photo, 3840)) + '"'
            + ' aria-label="' + esc(ariaLabel) + '">'
            + '<span class="photo-card__media">'
            + '<img class="photo-card__image reveal-image" src="' + esc(imageUrl(photo, 800)) + '"'
            + ' srcset="' + esc(srcset(photo, [640, 800, 1000])) + '"'
            + ' sizes="(min-width: 1100px) 24vw, (min-width: 900px) 32vw, (min-width: 600px) 48vw, 96vw"'
            + ' alt="' + esc(title) + '" loading="lazy" decoding="async">'
            + '</span>'
            + '<span class="photo-card__caption">'
            + '<span class="photo-card__title">' + esc(title) + '</span>'
            + '<span class="photo-card__meta">' + esc(metaParts.join(' · ')) + '</span>'
            + '</span>'
            + '</button>';
    }

    function explorerCard(category, index) {
        var order = category.order == null ? index : category.order;
        var image = category.cover
            ? '<img class="explorer-card__image" src="' + esc(imageUrl(category.cover, 640)) + '"'
                + ' srcset="' + esc(srcset(category.cover, [640, 1000, 1280, 1920, 2560])) + '"'
                + ' sizes="(min-width: 901px) 13vw, 33vw" alt="" loading="lazy" decoding="async" fetchpriority="low">'
            : '';
        return '<a class="explorer-card" href="' + esc(category.url) + '" data-explorer-card="' + index + '"'
            + ' style="--explorer-order: ' + order + '"'
            + ' aria-label="' + esc(category.title) + '分类，' + category.count + ' 张作品">'
            + '<span class="explorer-card__media">'
            + image
            + '<span class="explorer-card__scrim" aria-hidden="true"></span>'
            + '<span class="explorer-card__focus" aria-hidden="true">'
            + '<span class="explorer-card__focus-title">' + esc(category.title) + '</span>'
            + '<span class="explorer-card__focus-meta">' + category.count + ' 张作品</span>'
            + '</span>'
            + '<span class="explorer-card__corners" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'
            + '</span>'
            + '<span class="explorer-card__label">' + esc(category.title) + '</span>'
            + '</a>';
    }

    function showcaseCard(category, index) {
        var num = String(index + 1).padStart(2, '0');
        var image = category.cover
            ? '<img class="showcase-card__image" src="' + esc(imageUrl(category.cover, 1000)) + '" alt=""'
                + ' loading="' + (index === 0 ? 'eager' : 'lazy') + '" decoding="async">'
            : '';
        return '<a class="showcase-card' + (index === 0 ? ' is-active' : '') + '" href="' + esc(category.url) + '"'
            + ' data-showcase-card="' + index + '" aria-label="' + esc(category.title) + '，' + category.count + ' 张作品">'
            + image
            + '<span class="showcase-strip" aria-hidden="true">'
            + '<span class="showcase-strip__num">' + num + '</span>'
            + '<span class="showcase-strip__title">' + esc(category.title) + '</span>'
            + '<span class="showcase-strip__count">' + category.count + ' 张作品</span>'
            + '</span>'
            + '<span class="showcase-info" aria-hidden="true">'
            + '<span class="showcase-info__top">'
            + '<span class="showcase-info__meta">'
            + '<span class="showcase-info__num">' + num + '</span>'
            + '<span class="showcase-info__sep">·</span>'
            + '<span>' + category.count + ' 张作品</span>'
            + '</span>'
            + '<span class="showcase-info__title">' + esc(category.title) + '</span>'
            + '</span>'
            + '<span class="showcase-info__action">浏览作品 <span class="showcase-info__arrow">↗</span></span>'
            + '</span>'
            + '</a>';
    }

    function locationCard(location) {
        var cover = location.cover;
        return '<a class="location-card reveal-card" href="/gallery/?location=' + encodeURIComponent(location.slug) + '"'
            + ' aria-label="' + esc(location.name) + '，' + location.count + ' 张作品">'
            + '<span class="location-card__image">'
            + (cover ? '<img src="' + esc(imageUrl(cover, 1000)) + '" alt="" loading="lazy" decoding="async">' : '')
            + '</span>'
            + '<span class="location-card__body">'
            + '<span class="location-card__name">' + esc(location.name) + '</span>'
            + '<span class="location-card__count">' + location.count + ' 张作品</span>'
            + '</span>'
            + '</a>';
    }

    function renderHero(photos) {
        var hero = document.getElementById('hero');
        if (!hero) return;
        var featured = photos.filter(function (photo) { return photo.featured; });
        var list = featured.slice(0, 6);
        if (list.length < 3) list = photos.slice(0, 6);
        var first = list[0] || null;
        var media = hero.querySelector('.hero__media');
        if (media) {
            media.innerHTML = (first
                ? '<img class="hero__image is-active" id="hero-image" src="' + esc(imageUrl(first, 1920)) + '"'
                    + ' srcset="' + esc(srcset(first, [640, 960, 1280, 1920, 2560, 3840])) + '"'
                    + ' sizes="100vw" alt="' + esc(first.alt) + '" fetchpriority="high" decoding="async">'
                : '') + '<div class="hero__scrim"></div>';
        }

        var dots = document.getElementById('hero-dots');
        if (list.length > 1) {
            if (!dots) {
                dots = document.createElement('div');
                dots.className = 'hero__dots';
                dots.id = 'hero-dots';
                dots.setAttribute('aria-label', '首屏作品');
                if (media && media.parentNode) media.parentNode.insertBefore(dots, media.nextSibling);
                else hero.insertBefore(dots, hero.firstChild);
            }
            dots.innerHTML = list.map(function (photo, index) {
                return '<button class="hero-dot' + (index === 0 ? ' is-active' : '') + '" type="button"'
                    + ' data-hero-index="' + index + '" aria-label="显示第 ' + (index + 1) + ' 张作品"'
                    + ' aria-pressed="' + (index === 0 ? 'true' : 'false') + '"></button>';
            }).join('');
        } else if (dots && dots.parentNode) {
            dots.parentNode.removeChild(dots);
        }

        var meta = hero.querySelector('.hero__meta');
        if (!first) {
            if (meta && meta.parentNode) meta.parentNode.removeChild(meta);
        } else {
            if (!meta) {
                meta = document.createElement('div');
                meta.className = 'hero__meta';
                var scrollLink = hero.querySelector('.hero__scroll');
                if (scrollLink && scrollLink.parentNode === hero) hero.insertBefore(meta, scrollLink);
                else hero.appendChild(meta);
            }
            meta.innerHTML = '<span class="hero__caption" id="hero-caption">' + esc(first.alt) + '</span>'
                + (list.length > 1
                    ? '<div class="hero__markers" id="hero-markers" aria-label="首屏作品">'
                        + list.map(function (photo, index) {
                            return '<button class="hero-marker' + (index === 0 ? ' is-active' : '') + '" type="button"'
                                + ' data-hero-index="' + index + '" aria-label="显示第 ' + (index + 1) + ' 张作品"'
                                + ' aria-pressed="' + (index === 0 ? 'true' : 'false') + '"></button>';
                        }).join('')
                        + '</div>'
                    : '');
        }

        var dataElement = document.getElementById('hero-data');
        if (!dataElement) {
            dataElement = document.createElement('script');
            dataElement.type = 'application/json';
            dataElement.id = 'hero-data';
            hero.appendChild(dataElement);
        }
        dataElement.textContent = JSON.stringify(list.map(function (photo) {
            return {
                src: imageUrl(photo, 1920),
                title: photo.alt || '',
                srcset: srcset(photo, [640, 960, 1280, 1920, 2560, 3840]),
            };
        }));
    }

    function renderExplorer(data) {
        var section = document.querySelector('[data-home-explorer]');
        if (!section) return;
        var stage = section.querySelector('.home-explorer__stage');
        if (!stage) return;
        var photos = data.photos || [];
        var categories = (data.categories || []).map(function (category, index) {
            var items = byCategory(photos, category.key);
            return Object.assign({}, category, { count: items.length, cover: items[0] || null, order: index });
        });
        Array.prototype.forEach.call(stage.querySelectorAll('.explorer-card'), function (card) {
            card.parentNode.removeChild(card);
        });
        stage.insertAdjacentHTML('beforeend', categories.map(explorerCard).join(''));
        var viewLink = section.querySelector('[data-explorer-view]');
        if (viewLink && categories.length && categories[0].url) viewLink.setAttribute('href', categories[0].url);
    }

    function setFilterOptions(filters, key, options) {
        var container = filters.querySelector('[data-filter-group="' + key + '"] .filter-options');
        if (!container) return;
        container.innerHTML = '<button class="filter-option is-active" type="button" data-value="" aria-pressed="true">全部</button>'
            + options.map(function (option) {
                return '<button class="filter-option" type="button" data-value="' + esc(option.value) + '" aria-pressed="false">'
                    + esc(option.label) + '</button>';
            }).join('');
    }

    function renderGallery(data) {
        var grid = document.getElementById('photo-grid');
        var filters = document.querySelector('.gallery-filters');
        if (!grid || !filters) return;
        var photos = data.photos || [];
        setFilterOptions(filters, 'year', uniqueYears(photos).map(function (year) {
            return { value: year, label: year };
        }));
        setFilterOptions(filters, 'location', locationGroups(photos).map(function (location) {
            return { value: location.slug, label: location.name };
        }));
        var categories = (data.categories || []).slice().map(function (category, index) {
            return Object.assign({}, category, { count: byCategory(photos, category.key).length, order: index });
        }).sort(function (a, b) { return b.count - a.count || a.order - b.order; });
        setFilterOptions(filters, 'category', categories.map(function (category) {
            return { value: category.key, label: category.title };
        }));
        grid.innerHTML = photos.map(photoCard).join('');
        var countNumber = document.getElementById('photo-count-num');
        if (countNumber) countNumber.textContent = String(photos.length);
    }

    function renderCategoryPage(data) {
        var grid = document.querySelector('.photo-grid--category');
        if (!grid) return;
        var path = window.location.pathname.replace(/\/+$/, '');
        var key = path.split('/').pop();
        var photos = (data.photos || []).filter(function (photo) { return photo.category === key; });
        grid.innerHTML = photos.map(photoCard).join('');
        var count = document.querySelector('.gallery-page .photo-count');
        if (count) count.textContent = '共 ' + photos.length + ' 张作品';
        var existingEmpty = grid.parentNode.querySelector('.gallery-empty');
        if (!photos.length && !existingEmpty) {
            var empty = document.createElement('p');
            empty.className = 'gallery-empty';
            empty.textContent = '这个分类下还没有作品。';
            grid.parentNode.insertBefore(empty, grid.nextSibling);
        } else if (photos.length && existingEmpty) {
            existingEmpty.remove();
        }
    }

    function renderCategoriesIndex(data) {
        var showcase = document.querySelector('[data-category-showcase]');
        if (!showcase) return;
        var items = showcase.querySelector('.category-showcase__items');
        if (!items) return;
        var photos = data.photos || [];
        var categories = (data.categories || []).map(function (category, index) {
            var list = byCategory(photos, category.key);
            return Object.assign({}, category, { count: list.length, cover: list[0] || null, order: index });
        }).sort(function (a, b) { return (a.weight || 0) - (b.weight || 0) || a.order - b.order; });
        items.innerHTML = categories.map(showcaseCard).join('');
        var status = showcase.querySelector('[data-showcase-status]');
        if (status) status.textContent = '01 / ' + String(categories.length).padStart(2, '0');
    }

    function seriesCover(series, photos) {
        if (series.coverSlug) {
            var found = photos.find(function (photo) { return photo.slug === series.coverSlug; });
            if (found) return found;
        }
        return photos.find(function (photo) { return photo.seriesKey === series.key; }) || null;
    }

    function renderSeries(data) {
        var container = document.querySelector('[data-series-list]');
        if (!container) return;
        var photos = data.photos || [];
        var series = (data.series || []).map(function (item) {
            var items = photos.filter(function (photo) { return photo.seriesKey === item.key; });
            return Object.assign({}, item, { cover: seriesCover(item, photos), count: items.length, items: items });
        });
        var count = document.getElementById('series-count');
        if (count) count.textContent = '共 ' + series.length + ' 个专题';
        container.innerHTML = series.length
            ? series.map(function (item, index) {
                var cover = item.cover;
                return '<button class="series-card reveal-card" type="button" data-series-key="' + esc(item.key) + '">'
                    + '<span class="series-card__media">'
                    + (cover ? '<img class="reveal-image" src="' + esc(imageUrl(cover, 800)) + '"'
                        + ' srcset="' + esc(srcset(cover, [640, 800, 1200, 1920])) + '"'
                        + ' sizes="(min-width: 900px) 32vw, 92vw" alt="" loading="lazy" decoding="async">' : '')
                    + '</span>'
                    + '<span class="series-card__body">'
                    + '<span class="series-card__index">' + String(index + 1).padStart(2, '0') + '</span>'
                    + '<span class="series-card__title">' + esc(item.title) + '</span>'
                    + (item.subtitle ? '<span class="series-card__subtitle">' + esc(item.subtitle) + '</span>' : '')
                    + '<span class="series-card__meta">' + item.count + ' 张照片</span>'
                    + '</span></button>';
            }).join('')
            : '<p class="gallery-empty">还没有专题。以后这里会展示按故事组织的照片系列。</p>';

        var detail = document.querySelector('[data-series-detail]');
        var grid = document.getElementById('series-photo-grid');
        var head = document.getElementById('series-detail-head');
        var back = document.getElementById('series-back');
        if (!detail || !grid || !head) return;
        var open = function (key) {
            var item = series.find(function (entry) { return entry.key === key; });
            if (!item) return;
            head.innerHTML = '<h2>' + esc(item.title) + '</h2>'
                + (item.subtitle ? '<p class="series-detail__subtitle">' + esc(item.subtitle) + '</p>' : '')
                + (item.description ? '<p class="series-detail__desc">' + esc(item.description) + '</p>' : '')
                + '<p class="muted">' + item.count + ' 张照片</p>';
            grid.innerHTML = item.items.map(photoCard).join('');
            // 这些卡片是动态插入的，入场动画的观察器不会覆盖它们，直接标记为已显示。
            Array.prototype.forEach.call(grid.querySelectorAll('.reveal-card'), function (card) {
                card.classList.add('is-revealed');
            });
            Array.prototype.forEach.call(grid.querySelectorAll('.reveal-image'), function (image) {
                image.classList.add('is-loaded');
            });
            container.hidden = true;
            detail.hidden = false;
            window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
        };
        container.addEventListener('click', function (event) {
            var card = event.target.closest('[data-series-key]');
            if (card) open(card.getAttribute('data-series-key'));
        });
        if (back) back.addEventListener('click', function () {
            detail.hidden = true;
            container.hidden = false;
        });
        var fromUrl = new URLSearchParams(window.location.search).get('series');
        if (fromUrl && series.some(function (item) { return item.key === fromUrl; })) open(fromUrl);
    }

    function renderFootprint(data) {
        var page = document.querySelector('.footprint-page');
        if (!page) return;
        var containers = page.querySelectorAll('.container');
        var body = containers[containers.length - 1];
        if (!body) return;
        var groups = locationGroups(data.photos || []);
        body.innerHTML = groups.length
            ? '<div class="location-grid">' + groups.map(locationCard).join('') + '</div>'
                + '<p class="footprint-stat"><span class="footprint-stat__dot" aria-hidden="true"></span>已记录 '
                + groups.length + ' 处地点</p>'
            : '<p class="gallery-empty">还没有地点记录。</p>';
    }

    function renderSiteSettings(settings) {
        if (!settings) return;
        var siteNameMeta = document.querySelector('meta[property="og:site_name"]');
        var builtSiteTitle = siteNameMeta ? siteNameMeta.getAttribute('content') : '';

        var setText = function (selector, value) {
            if (!value) return;
            Array.prototype.forEach.call(document.querySelectorAll(selector), function (element) {
                element.textContent = value;
            });
        };
        setText('[data-site-title]', settings.siteTitle);
        setText('[data-site-bio]', settings.bio);
        setText('[data-about-title]', settings.aboutTitle);
        setText('.hero__kicker', settings.heroKicker);
        setText('.hero__title', settings.heroTitle);
        setText('.hero__subtitle', settings.heroSubtitle);

        var prose = document.querySelector('[data-about-content]');
        if (prose && settings.aboutContent) prose.innerHTML = settings.aboutContent;

        var footerNote = document.querySelector('[data-footer-note]');
        if (footerNote) footerNote.textContent = settings.footerNote || '';

        if (settings.description) {
            Array.prototype.forEach.call(
                document.querySelectorAll('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]'),
                function (element) { element.setAttribute('content', settings.description); },
            );
        }
        if (settings.siteTitle && builtSiteTitle) {
            document.title = document.title.split(builtSiteTitle).join(settings.siteTitle);
            if (siteNameMeta) siteNameMeta.setAttribute('content', settings.siteTitle);
        }
    }

    function renderAll(data) {
        if (!data) return;
        renderSiteSettings(data.settings);
        if (!Array.isArray(data.photos)) return;
        renderHero(data.photos);
        renderExplorer(data);
        renderGallery(data);
        renderCategoryPage(data);
        renderCategoriesIndex(data);
        renderFootprint(data);
        renderSeries(data);
    }

    function load() {
        return fetch(API_PATH, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
            .then(function (response) {
                if (!response.ok) throw new Error('api ' + response.status);
                return response.json();
            })
            .catch(function () {
                if (window.location.origin === PRIMARY_ORIGIN) return null;
                return fetch(FALLBACK_API, { headers: { Accept: 'application/json' } })
                    .then(function (response) { return response.ok ? response.json() : null; })
                    .catch(function () { return null; });
            })
            .then(function (data) {
                try { renderAll(data); } catch (error) {
                    if (window.console && console.warn) console.warn('photo render failed', error);
                }
            })
            .catch(function () {});
    }

    var loadPromise = load();
    var timeout = new Promise(function (resolve) { window.setTimeout(resolve, 2500); });
    window.__photosReady = Promise.race([loadPromise, timeout]);
})();
