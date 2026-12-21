(function () {
    'use strict';

    var start = function () {

    var root = document.documentElement;
    var body = document.body;
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    root.classList.add('js');
    root.setAttribute('data-ready', 'true');

    /* ---------- Reveal helpers ---------- */

    (function initReveals() {
        var cards = Array.prototype.slice.call(document.querySelectorAll('.reveal-card'));
        var images = Array.prototype.slice.call(document.querySelectorAll('.reveal-image'));

        if (reduceMotion || !('IntersectionObserver' in window)) {
            cards.forEach(function (card) {
                card.classList.add('is-revealed');
            });
        } else {
            var cardObserver = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) {
                        return;
                    }
                    entry.target.classList.add('is-revealed');
                    cardObserver.unobserve(entry.target);
                });
            }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
            cards.forEach(function (card) {
                cardObserver.observe(card);
            });
        }

        images.forEach(function (image) {
            var markLoaded = function () {
                image.classList.add('is-loaded');
            };
            image.addEventListener('animationend', function (event) {
                if (event.animationName === 'image-reveal') {
                    image.classList.add('is-animated');
                }
            });
            if (image.complete && image.naturalWidth > 0) {
                markLoaded();
            } else {
                image.addEventListener('load', markLoaded, { once: true });
                image.addEventListener('error', markLoaded, { once: true });
            }
        });
    })();

    /* ---------- Theme ---------- */

    var themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
        var applyTheme = function (next) {
            root.setAttribute('data-theme', next);
            try {
                localStorage.setItem('theme', next);
            } catch (e) {}
            themeToggle.setAttribute('aria-label', next === 'dark' ? '切换为浅色主题' : '切换为深色主题');
        };
        applyTheme(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
        themeToggle.addEventListener('click', function () {
            var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            if (document.startViewTransition && !reduceMotion) {
                root.classList.add('theme-switching');
                var transition = document.startViewTransition(function () {
                    applyTheme(next);
                });
                if (transition.finished && transition.finished.finally) {
                    transition.finished.finally(function () {
                        root.classList.remove('theme-switching');
                    });
                } else {
                    window.setTimeout(function () {
                        root.classList.remove('theme-switching');
                    }, 350);
                }
            } else {
                applyTheme(next);
            }
        });
    }

    /* ---------- Header + mobile navigation ---------- */

    var header = document.getElementById('site-header');
    if (header) {
        var updateHeader = function () {
            header.classList.toggle('is-scrolled', window.scrollY > 24);
        };
        updateHeader();
        window.addEventListener('scroll', updateHeader, { passive: true });
    }

    var navToggle = document.getElementById('nav-toggle');
    var nav = document.getElementById('site-nav');
    if (navToggle && nav) {
        var setNavOpen = function (open) {
            body.classList.toggle('nav-open', open);
            navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            navToggle.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
        };

        navToggle.addEventListener('click', function () {
            setNavOpen(!body.classList.contains('nav-open'));
        });

        nav.addEventListener('click', function (event) {
            if (event.target.closest('a')) {
                setNavOpen(false);
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && body.classList.contains('nav-open')) {
                setNavOpen(false);
                navToggle.focus();
            }
        });

        window.addEventListener('resize', function () {
            if (window.innerWidth > 900 && body.classList.contains('nav-open')) {
                setNavOpen(false);
            }
        });
    }

    /* ---------- Home hero carousel ---------- */

    var hero = document.getElementById('hero');
    var heroImage = document.getElementById('hero-image');
    if (hero && heroImage) {
        var heroData = document.getElementById('hero-data');
        var heroSlides = [];
        if (heroData) {
            try {
                heroSlides = JSON.parse(heroData.textContent || '[]');
            } catch (e) {
                heroSlides = [];
            }
        }

        if (heroSlides.length) {
            var heroMedia = heroImage.parentNode;
            var heroScrim = heroMedia.querySelector('.hero__scrim');
            var heroBuffer = document.createElement('img');
            heroBuffer.className = 'hero__image';
            heroBuffer.decoding = 'async';
            heroBuffer.sizes = '100vw';
            heroBuffer.setAttribute('aria-hidden', 'true');
            heroMedia.insertBefore(heroBuffer, heroScrim || null);

            var heroControls = Array.prototype.slice.call(hero.querySelectorAll('[data-hero-index]'));
            var heroCaption = document.getElementById('hero-caption');
            var heroInterval = parseInt(hero.getAttribute('data-hero-interval'), 10) || 6000;
            var currentSlide = 0;
            var currentLayer = heroImage;
            var nextLayer = heroBuffer;
            var transitioning = false;
            var pendingSlide = null;
            var paused = false;
            var hoverPaused = false;
            var focusPaused = false;
            var timer = null;
            var transitionSeq = 0;

            heroImage.classList.add('is-active');

            var paintHeroControls = function (index) {
                heroControls.forEach(function (control) {
                    var active = Number(control.getAttribute('data-hero-index')) === index;
                    control.classList.toggle('is-active', active);
                    control.setAttribute('aria-pressed', active ? 'true' : 'false');
                });
            };

            var syncPause = function () {
                paused = hoverPaused || focusPaused;
                hero.classList.toggle('is-paused', paused);
            };

            var finishHeroTransition = function (sequence, oldLayer) {
                if (sequence !== transitionSeq) {
                    return;
                }
                oldLayer.classList.remove('is-active');
                oldLayer.classList.add('is-retiring');
                oldLayer.setAttribute('aria-hidden', 'true');
                currentLayer.classList.remove('is-retiring');
                currentLayer.removeAttribute('aria-hidden');
                nextLayer = oldLayer;
                transitioning = false;
                if (pendingSlide !== null) {
                    var queued = pendingSlide;
                    pendingSlide = null;
                    if (queued !== currentSlide) {
                        showHeroSlide(queued);
                    }
                }
            };

            var showHeroSlide = function (index) {
                var nextIndex = ((index % heroSlides.length) + heroSlides.length) % heroSlides.length;
                var slide = heroSlides[nextIndex];
                if (!slide) {
                    return;
                }
                if (transitioning) {
                    pendingSlide = nextIndex;
                    return;
                }
                if (nextIndex === currentSlide) {
                    return;
                }

                currentSlide = nextIndex;
                paintHeroControls(nextIndex);
                if (heroCaption) {
                    heroCaption.textContent = slide.title || '';
                }

                transitioning = true;
                var sequence = ++transitionSeq;
                var oldLayer = currentLayer;

                var preloaded = new Image();
                preloaded.onload = function () {
                    if (sequence !== transitionSeq) {
                        return;
                    }
                    nextLayer.classList.remove('is-active');
                    nextLayer.classList.remove('is-retiring');
                    nextLayer.style.zIndex = '2';
                    oldLayer.style.zIndex = '1';
                    nextLayer.srcset = slide.srcset || '';
                    nextLayer.src = slide.src;
                    nextLayer.alt = slide.title || '';
                    void nextLayer.offsetWidth;
                    nextLayer.classList.add('is-active');
                    currentLayer = nextLayer;
                    nextLayer = oldLayer;
                    window.setTimeout(function () {
                        finishHeroTransition(sequence, oldLayer);
                    }, reduceMotion ? 20 : 1150);
                };
                preloaded.onerror = function () {
                    if (sequence !== transitionSeq) {
                        return;
                    }
                    nextLayer.classList.remove('is-active');
                    nextLayer.classList.remove('is-retiring');
                    nextLayer.style.zIndex = '2';
                    oldLayer.style.zIndex = '1';
                    nextLayer.srcset = '';
                    nextLayer.src = slide.src;
                    nextLayer.alt = slide.title || '';
                    void nextLayer.offsetWidth;
                    nextLayer.classList.add('is-active');
                    currentLayer = nextLayer;
                    nextLayer = oldLayer;
                    window.setTimeout(function () {
                        finishHeroTransition(sequence, oldLayer);
                    }, reduceMotion ? 20 : 1150);
                };
                if (slide.srcset) {
                    preloaded.srcset = slide.srcset;
                    preloaded.sizes = '100vw';
                }
                preloaded.src = slide.src;
            };

            var startHero = function () {
                if (timer) {
                    clearInterval(timer);
                    timer = null;
                }
                if (reduceMotion || heroSlides.length < 2) {
                    return;
                }
                timer = setInterval(function () {
                    if (!paused && !document.hidden) {
                        showHeroSlide(currentSlide + 1);
                    }
                }, heroInterval);
            };

            heroControls.forEach(function (control) {
                control.addEventListener('click', function () {
                    showHeroSlide(Number(control.getAttribute('data-hero-index')) || 0);
                    startHero();
                });
            });

            hero.addEventListener('pointerenter', function () {
                hoverPaused = true;
                syncPause();
            });
            hero.addEventListener('pointerleave', function () {
                hoverPaused = false;
                syncPause();
            });
            hero.addEventListener('focusin', function () {
                focusPaused = true;
                syncPause();
            });
            hero.addEventListener('focusout', function (event) {
                if (!hero.contains(event.relatedTarget)) {
                    focusPaused = false;
                    syncPause();
                }
            });

            paintHeroControls(0);
            startHero();
        }
    }

    /* ---------- Home explorer (Project Aperture inspired focus stage) ---------- */

    (function initHomeExplorers() {
        var sections = Array.prototype.slice.call(document.querySelectorAll('[data-home-explorer]'));
        if (!sections.length) {
            return;
        }

        var deskQuery = window.matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');

        sections.forEach(function (section) {
            var stage = section.querySelector('.home-explorer__stage');
            var cards = Array.prototype.slice.call(section.querySelectorAll('[data-explorer-card]'));
            if (!stage || !cards.length) {
                return;
            }

            var controls = section.querySelector('[data-explorer-controls]');
            var closeButton = section.querySelector('[data-explorer-close]');
            var viewLink = section.querySelector('[data-explorer-view]');
            var counter = section.querySelector('[data-explorer-counter]');
            var activeIndex = 0;
            var mode = 'overview';
            var enabled = false;
            var resizeFrame = null;

            if (reduceMotion || !('IntersectionObserver' in window)) {
                section.classList.add('is-in-view');
            } else {
                var sectionObserver = new IntersectionObserver(function (entries) {
                    entries.forEach(function (entry) {
                        if (entry.isIntersecting) {
                            section.classList.add('is-in-view');
                            sectionObserver.disconnect();
                        }
                    });
                }, { threshold: 0.12 });
                sectionObserver.observe(section);
            }

            var pad2 = function (value) {
                return String(value).padStart(2, '0');
            };

            var setControlsState = function (focused) {
                if (!controls) {
                    return;
                }
                controls.inert = !focused;
                controls.setAttribute('aria-hidden', focused ? 'false' : 'true');
            };

            var setCardSizes = function (focused) {
                cards.forEach(function (card) {
                    var image = card.querySelector('.explorer-card__image');
                    if (!image) {
                        return;
                    }
                    image.sizes = focused ? '(min-width: 901px) 58vw, 100vw' : '(min-width: 901px) 13vw, 33vw';
                });
            };

            var updateControls = function () {
                var focused = mode === 'focus';
                if (!focused) {
                    if (counter) {
                        counter.textContent = '';
                    }
                    if (viewLink) {
                        var fallbackCard = cards[activeIndex] || cards[0];
                        viewLink.setAttribute('href', fallbackCard ? fallbackCard.getAttribute('href') : '#categories');
                    }
                    return;
                }
                var activeCard = cards[activeIndex];
                if (counter) {
                    counter.textContent = pad2(activeIndex + 1) + ' / ' + pad2(cards.length);
                }
                if (viewLink && activeCard) {
                    viewLink.setAttribute('href', activeCard.getAttribute('href'));
                }
            };

            var layout = function () {
                if (!enabled) {
                    return;
                }
                var stageWidth = stage.clientWidth;
                var stageHeight = stage.clientHeight;
                var count = cards.length;
                var gap = Math.min(42, Math.max(20, stageWidth * 0.03));
                var cardWidth = Math.min(164, Math.max(104, (stageWidth - gap * (count - 1)) / count));
                var cardHeight = cardWidth * 1.25;
                var totalWidth = count * cardWidth + (count - 1) * gap;
                var startX = (stageWidth - totalWidth) / 2;
                var overviewY = (stageHeight - cardHeight) / 2;
                var focusWidth = Math.min(stageWidth * 0.58, 820);
                var focusHeight = focusWidth / 1.54;
                if (focusHeight > stageHeight - 32) {
                    focusHeight = stageHeight - 32;
                    focusWidth = focusHeight * 1.54;
                }
                var focusX = (stageWidth - focusWidth) / 2;
                var focusY = (stageHeight - focusHeight) / 2;
                var focusGap = Math.max(28, focusWidth * 0.07);

                stage.style.setProperty('--explorer-overview-top', overviewY + 'px');

                cards.forEach(function (card, index) {
                    var image = card.querySelector('.explorer-card__image');
                    if (mode === 'overview') {
                        var x = startX + index * (cardWidth + gap);
                        card.style.width = cardWidth + 'px';
                        card.style.height = cardHeight + 'px';
                        card.style.transform = 'translate3d(' + x + 'px, ' + overviewY + 'px, 0)';
                        card.style.zIndex = '1';
                        card.style.opacity = '1';
                        card.style.pointerEvents = 'auto';
                        card.classList.remove('is-current');
                        if (image) {
                            image.sizes = '(min-width: 901px) 13vw, 33vw';
                        }
                    } else {
                        var offset = index - activeIndex;
                        var focusXForCard = focusX + offset * (focusWidth + focusGap);
                        card.style.width = focusWidth + 'px';
                        card.style.height = focusHeight + 'px';
                        card.style.transform = 'translate3d(' + focusXForCard + 'px, ' + focusY + 'px, 0)';
                        card.style.zIndex = offset === 0 ? '3' : '2';
                        card.style.opacity = offset === 0 ? '1' : (Math.abs(offset) === 1 ? '0.55' : '0');
                        card.style.pointerEvents = Math.abs(offset) <= 1 ? 'auto' : 'none';
                        card.classList.toggle('is-current', offset === 0);
                        if (image) {
                            image.sizes = Math.abs(offset) <= 1 ? '(min-width: 901px) 58vw, 100vw' : '(min-width: 901px) 13vw, 33vw';
                        }
                    }
                });
            };

            var paint = function () {
                section.dataset.view = mode;
                section.classList.toggle('is-focused', mode === 'focus');
                setControlsState(mode === 'focus');
                updateControls();
                layout();
            };

            var enterFocus = function (index) {
                if (!enabled) {
                    return;
                }
                activeIndex = ((index % cards.length) + cards.length) % cards.length;
                mode = 'focus';
                paint();
            };

            var exitFocus = function (restoreFocus) {
                if (mode !== 'focus') {
                    return;
                }
                var activeCard = cards[activeIndex];
                mode = 'overview';
                paint();
                if (restoreFocus && activeCard) {
                    activeCard.focus({ preventScroll: true });
                }
            };

            cards.forEach(function (card, index) {
                card.addEventListener('click', function (event) {
                    if (!enabled) {
                        return;
                    }
                    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                        return;
                    }
                    if (mode === 'overview') {
                        event.preventDefault();
                        enterFocus(index);
                        return;
                    }
                    if (index !== activeIndex) {
                        event.preventDefault();
                        activeIndex = index;
                        paint();
                        card.focus({ preventScroll: true });
                    }
                });
            });

            if (closeButton) {
                closeButton.addEventListener('click', function () {
                    exitFocus(true);
                });
            }

            section.addEventListener('keydown', function (event) {
                if (!enabled || mode !== 'focus') {
                    return;
                }
                if (event.key === 'Escape') {
                    event.preventDefault();
                    exitFocus(true);
                    return;
                }
                if (event.target.closest('.home-explorer__controls')) {
                    return;
                }
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                    event.preventDefault();
                    activeIndex = (activeIndex + (event.key === 'ArrowRight' ? 1 : -1) + cards.length) % cards.length;
                    paint();
                    cards[activeIndex].focus({ preventScroll: true });
                }
            });

            var resetLayout = function () {
                cards.forEach(function (card) {
                    card.style.width = '';
                    card.style.height = '';
                    card.style.transform = '';
                    card.style.zIndex = '';
                    card.style.opacity = '';
                    card.style.pointerEvents = '';
                    card.classList.remove('is-current');
                });
                setCardSizes(false);
            };

            var enable = function () {
                enabled = true;
                section.classList.add('is-explorer-ready');
                activeIndex = 0;
                mode = 'overview';
                paint();
            };

            var disable = function () {
                enabled = false;
                mode = 'overview';
                section.classList.remove('is-explorer-ready', 'is-focused');
                section.dataset.view = 'overview';
                setControlsState(false);
                resetLayout();
                if (counter) {
                    counter.textContent = '';
                }
                if (viewLink) {
                    viewLink.setAttribute('href', cards[0] ? cards[0].getAttribute('href') : '#categories');
                }
            };

            var onResize = function () {
                if (!enabled) {
                    return;
                }
                if (resizeFrame) {
                    cancelAnimationFrame(resizeFrame);
                }
                resizeFrame = requestAnimationFrame(function () {
                    resizeFrame = null;
                    layout();
                });
            };

            if (deskQuery.matches) {
                enable();
            } else {
                section.dataset.view = 'overview';
                setControlsState(false);
            }

            var onQueryChange = function (event) {
                if (event.matches) {
                    enable();
                } else {
                    disable();
                }
            };
            if (deskQuery.addEventListener) {
                deskQuery.addEventListener('change', onQueryChange);
            } else if (deskQuery.addListener) {
                deskQuery.addListener(onQueryChange);
            }
            window.addEventListener('resize', onResize, { passive: true });
        });
    })();

    /* ---------- Gallery filters ---------- */

    var galleryFilters = document.querySelector('.gallery-filters');
    var photoGrid = document.getElementById('photo-grid');
    if (galleryFilters && photoGrid) {
        var galleryCards = Array.prototype.slice.call(photoGrid.querySelectorAll('.photo-card'));
        var filterGroups = Array.prototype.slice.call(galleryFilters.querySelectorAll('[data-filter-group]'));
        var countNumber = document.getElementById('photo-count-num');
        var emptyState = document.getElementById('gallery-empty');
        var filterState = {};
        var filterParams = new URLSearchParams(window.location.search);

        filterGroups.forEach(function (group) {
            var key = group.getAttribute('data-filter-group');
            var buttons = Array.prototype.slice.call(group.querySelectorAll('.filter-option'));
            var requested = filterParams.get(key) || '';
            if (!buttons.some(function (button) { return button.getAttribute('data-value') === requested; })) {
                requested = '';
            }
            filterState[key] = requested;
        });

        var paintFilterButtons = function () {
            filterGroups.forEach(function (group) {
                var key = group.getAttribute('data-filter-group');
                var buttons = Array.prototype.slice.call(group.querySelectorAll('.filter-option'));
                buttons.forEach(function (button) {
                    var active = button.getAttribute('data-value') === (filterState[key] || '');
                    button.classList.toggle('is-active', active);
                    button.setAttribute('aria-pressed', active ? 'true' : 'false');
                });
            });
        };

        var galleryMatches = function (card) {
            return filterGroups.every(function (group) {
                var key = group.getAttribute('data-filter-group');
                var value = filterState[key] || '';
                if (!value) {
                    return true;
                }
                if (key === 'scope') {
                    return (card.getAttribute('data-scope') || '').split(/\s+/).indexOf(value) !== -1;
                }
                return (card.getAttribute('data-' + key) || '') === value;
            });
        };

        var syncFilterUrl = function () {
            var params = new URLSearchParams(window.location.search);
            filterGroups.forEach(function (group) {
                var key = group.getAttribute('data-filter-group');
                if (filterState[key]) {
                    params.set(key, filterState[key]);
                } else {
                    params.delete(key);
                }
            });
            var query = params.toString();
            var url = window.location.pathname + (query ? '?' + query : '') + window.location.hash;
            if (window.history && window.history.replaceState) {
                window.history.replaceState(null, '', url);
            }
        };

        var applyGalleryFilters = function () {
            var visible = 0;
            var entering = [];
            galleryCards.forEach(function (card) {
                var wasHidden = card.hidden;
                var matches = galleryMatches(card);
                card.hidden = !matches;
                if (matches) {
                    visible++;
                    if (wasHidden) {
                        card.classList.remove('is-revealed');
                        entering.push(card);
                    }
                }
            });
            if (entering.length && !reduceMotion) {
                requestAnimationFrame(function () {
                    entering.forEach(function (card) {
                        card.classList.add('is-revealed');
                    });
                });
            } else {
                entering.forEach(function (card) {
                    card.classList.add('is-revealed');
                });
            }
            if (countNumber) {
                countNumber.textContent = String(visible);
            }
            if (emptyState) {
                emptyState.hidden = visible !== 0;
            }
        };

        filterGroups.forEach(function (group) {
            var key = group.getAttribute('data-filter-group');
            group.addEventListener('click', function (event) {
                var button = event.target.closest('.filter-option');
                if (!button) {
                    return;
                }
                filterState[key] = button.getAttribute('data-value') || '';
                paintFilterButtons();
                applyGalleryFilters();
                syncFilterUrl();
            });
        });

        paintFilterButtons();
        applyGalleryFilters();
    }

    /* ---------- Category showcase ---------- */

    Array.prototype.forEach.call(document.querySelectorAll('[data-category-showcase]'), function (showcase) {
        var cards = Array.prototype.slice.call(showcase.querySelectorAll('[data-showcase-card]'));
        if (!cards.length) {
            return;
        }
        var status = showcase.querySelector('[data-showcase-status]');
        var activeIndex = cards.findIndex(function (card) { return card.classList.contains('is-active'); });
        if (activeIndex < 0) {
            activeIndex = 0;
        }

        var paintShowcase = function () {
            cards.forEach(function (card, index) {
                card.classList.toggle('is-active', index === activeIndex);
            });
            if (status) {
                status.textContent = String(activeIndex + 1).padStart(2, '0') + ' / ' + String(cards.length).padStart(2, '0');
            }
        };

        var setShowcaseActive = function (index) {
            activeIndex = ((index % cards.length) + cards.length) % cards.length;
            paintShowcase();
        };

        cards.forEach(function (card, index) {
            card.addEventListener('click', function (event) {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                    return;
                }
                if (index !== activeIndex) {
                    event.preventDefault();
                    setShowcaseActive(index);
                }
            });
        });

        var previousButton = showcase.querySelector('[data-showcase-prev]');
        var nextButton = showcase.querySelector('[data-showcase-next]');
        if (previousButton) {
            previousButton.addEventListener('click', function () {
                setShowcaseActive(activeIndex - 1);
            });
        }
        if (nextButton) {
            nextButton.addEventListener('click', function () {
                setShowcaseActive(activeIndex + 1);
            });
        }

        paintShowcase();
    });

    /* ---------- Lightbox ---------- */

    var lightbox = document.getElementById('lightbox');
    if (lightbox) {
        var lightboxImage = document.getElementById('lightbox-image');
        var lightboxBackdropImage = document.getElementById('lightbox-backdrop');
        var lightboxTitle = document.getElementById('lightbox-title');
        var lightboxMeta = document.getElementById('lightbox-meta');
        var lightboxTags = document.getElementById('lightbox-tags');
        var lightboxCounter = document.getElementById('lightbox-counter');
        var lightboxClose = document.getElementById('lightbox-close');
        var lightboxPrev = document.getElementById('lightbox-prev');
        var lightboxNext = document.getElementById('lightbox-next');
        var lightboxPlay = document.getElementById('lightbox-play');
        var lightboxFullscreen = document.getElementById('lightbox-fullscreen');
        var lightboxMagnify = document.getElementById('lightbox-magnify');
        var lightboxProgressFill = document.getElementById('lightbox-progress-fill');
        var lightboxStrip = document.getElementById('lightbox-strip');
        var lightboxDialog = lightbox.querySelector('.lightbox__dialog');
        var lightboxScrim = lightbox.querySelector('[data-lightbox-close]');
        var lightboxFigure = lightbox.querySelector('.lightbox__figure');
        var lightboxPanel = lightbox.querySelector('.lightbox__panel');
        var lightboxAnalysisTrigger = document.getElementById('lightbox-analysis-trigger');
        var lightboxAnalysis = document.getElementById('lightbox-analysis');
        var lightboxAnalysisStatus = document.getElementById('lightbox-analysis-status');
        var lightboxAnalysisContent = document.getElementById('lightbox-analysis-content');
        var lightboxAnalysisError = document.getElementById('analysis-error');
        var lightboxAnalysisCollapse = document.getElementById('lightbox-analysis-collapse');
        var analysisHistogram = document.getElementById('analysis-histogram');
        var analysisLegend = lightbox.querySelector('.analysis-legend');
        var analysisZone = document.getElementById('analysis-zone');
        var analysisRatioShadow = document.getElementById('analysis-ratio-shadow');
        var analysisRatioMid = document.getElementById('analysis-ratio-mid');
        var analysisRatioHigh = document.getElementById('analysis-ratio-high');
        var analysisRatioText = document.getElementById('analysis-ratio-text');
        var analysisToneName = document.getElementById('analysis-tone-name');
        var analysisDr = document.getElementById('analysis-dr');
        var analysisP50 = document.getElementById('analysis-p50');
        var analysisPalette = document.getElementById('analysis-palette');
        var analysisSat = document.getElementById('analysis-sat');
        var analysisSatName = document.getElementById('analysis-sat-name');
        var analysisHue = document.getElementById('analysis-hue');
        var analysisHueName = document.getElementById('analysis-hue-name');
        var lightboxCards = [];
        var lightboxIndex = 0;
        var lastFocused = null;
        var lightboxClosing = false;
        var lightboxCloseTimer = null;
        var autoplayOn = false;
        var autoplayTimer = null;
        var autoplayDelay = 5000;

        var fullscreenActive = false;
        var idleTimer = null;
        var idleActive = false;
        var zoomActive = false;
        var zoomScale = 1;
        var zoomX = 0;
        var zoomY = 0;
        var zoomBaseWidth = 0;
        var zoomBaseHeight = 0;
        var activePointers = {};
        var panState = null;
        var pinchState = null;
        var swipeState = null;
        var analysisOpen = false;
        var analysisSeq = 0;
        var analysisCache = {};
        var fullImageToken = 0;
        var introToken = 0;
        var introTimer = null;

        var clampNumber = function (value, min, max) {
            return Math.min(max, Math.max(min, value));
        };

        var padNumber = function (value) {
            return String(value).padStart(2, '0');
        };

        var getVisibleCards = function () {
            return Array.prototype.slice.call(document.querySelectorAll('.photo-card')).filter(function (card) {
                return !card.hidden && card.getClientRects().length > 0;
            });
        };

        var thumbnailUrl = function (card) {
            return (card.getAttribute('data-full') || '').replace(/\/w_(1920|2560|3840)\//, '/w_640/');
        };

        var addMetaRow = function (label, value) {
            if (!value) {
                return;
            }
            var row = document.createElement('div');
            row.className = 'lightbox__meta-row';
            var term = document.createElement('dt');
            term.textContent = label;
            var detail = document.createElement('dd');
            detail.textContent = value;
            row.appendChild(term);
            row.appendChild(detail);
            lightboxMeta.appendChild(row);
        };

        var renderInfo = function (card) {
            var title = card.getAttribute('data-title') || '照片';
            lightboxTitle.textContent = title;

            lightboxTags.textContent = '';
            var categoryTitle = card.getAttribute('data-category-title');
            var categoryUrl = card.getAttribute('data-category-url');
            if (categoryTitle) {
                var tag = document.createElement(categoryUrl ? 'a' : 'span');
                if (categoryUrl) {
                    tag.setAttribute('href', categoryUrl);
                }
                tag.className = 'lightbox__tag';
                tag.textContent = categoryTitle;
                lightboxTags.appendChild(tag);
            }
            lightboxTags.hidden = !lightboxTags.children.length;

            lightboxMeta.textContent = '';
            addMetaRow('地点', card.getAttribute('data-place') || card.getAttribute('data-location-name'));
            addMetaRow('日期', card.getAttribute('data-date-short') || card.getAttribute('data-date'));
            addMetaRow('机身', card.getAttribute('data-camera'));
            addMetaRow('镜头', card.getAttribute('data-lens'));
            addMetaRow('焦距', card.getAttribute('data-focal') ? card.getAttribute('data-focal') + 'mm' : '');
            addMetaRow('光圈', card.getAttribute('data-aperture') ? 'f/' + card.getAttribute('data-aperture') : '');
            addMetaRow('快门', card.getAttribute('data-shutter') ? card.getAttribute('data-shutter') + 's' : '');
            addMetaRow('感光度', card.getAttribute('data-iso') ? 'ISO ' + card.getAttribute('data-iso') : '');
            lightboxMeta.hidden = !lightboxMeta.children.length;
        };

        /* ===== Image analysis: client-side statistics of the displayed photo ===== */

        var rgbToHex = function (r, g, b) {
            var toHex = function (value) {
                var hex = clampNumber(Math.round(value), 0, 255).toString(16);
                return hex.length < 2 ? '0' + hex : hex;
            };
            return '#' + toHex(r) + toHex(g) + toHex(b);
        };

        var rgbToHsl = function (r, g, b) {
            r /= 255;
            g /= 255;
            b /= 255;
            var max = Math.max(r, g, b);
            var min = Math.min(r, g, b);
            var l = (max + min) / 2;
            var h = 0;
            var s = 0;
            if (max !== min) {
                var d = max - min;
                s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
                if (max === r) {
                    h = (g - b) / d + (g < b ? 6 : 0);
                } else if (max === g) {
                    h = (b - r) / d + 2;
                } else {
                    h = (r - g) / d + 4;
                }
                h /= 6;
            }
            return {
                h: Math.round(h * 360),
                s: Math.round(s * 100),
                l: Math.round(l * 100)
            };
        };

        var smoothHistogram = function (hist) {
            var out = new Float64Array(hist.length);
            for (var i = 0; i < hist.length; i += 1) {
                var sum = 0;
                var count = 0;
                for (var k = i - 2; k <= i + 2; k += 1) {
                    if (k >= 0 && k < hist.length) {
                        sum += hist[k];
                        count += 1;
                    }
                }
                out[i] = sum / count;
            }
            return out;
        };

        var histogramPercentile = function (hist, total, percentile) {
            var target = total * percentile;
            var acc = 0;
            for (var i = 0; i < hist.length; i += 1) {
                acc += hist[i];
                if (acc >= target) {
                    return i;
                }
            }
            return hist.length - 1;
        };

        var hueGroupOf = function (degree) {
            if (degree >= 345 || degree < 15) { return 0; }
            if (degree < 45) { return 1; }
            if (degree < 75) { return 2; }
            if (degree < 165) { return 3; }
            if (degree < 195) { return 4; }
            if (degree < 255) { return 5; }
            if (degree < 285) { return 6; }
            return 7;
        };

        var hueGroupNames = ['红', '橙', '黄', '绿', '青', '蓝', '紫', '品红'];

        var computeImageAnalysis = function (image) {
            var naturalWidth = image.naturalWidth || image.width;
            var naturalHeight = image.naturalHeight || image.height;
            if (!naturalWidth || !naturalHeight) {
                throw new Error('image has no size');
            }
            var maxSide = 240;
            var ratio = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight));
            var width = Math.max(1, Math.round(naturalWidth * ratio));
            var height = Math.max(1, Math.round(naturalHeight * ratio));
            var canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            var ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) {
                throw new Error('canvas context unavailable');
            }
            ctx.drawImage(image, 0, 0, width, height);
            var pixels = ctx.getImageData(0, 0, width, height).data;
            var total = width * height;

            var histR = new Uint32Array(256);
            var histG = new Uint32Array(256);
            var histB = new Uint32Array(256);
            var histLum = new Uint32Array(256);
            var histSat = new Uint32Array(100);
            var histHue = new Float64Array(36);
            var bucketCounts = new Uint32Array(4096);
            var bucketR = new Float64Array(4096);
            var bucketG = new Float64Array(4096);
            var bucketB = new Float64Array(4096);
            var shadowCount = 0;
            var midCount = 0;
            var highCount = 0;
            var clipDark = 0;
            var clipBright = 0;
            var satSum = 0;
            var hueWeight = 0;

            for (var i = 0; i < pixels.length; i += 4) {
                var r = pixels[i];
                var g = pixels[i + 1];
                var b = pixels[i + 2];
                histR[r] += 1;
                histG[g] += 1;
                histB[b] += 1;

                var luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                var lum = Math.round(luminance);
                histLum[lum] += 1;

                if (lum <= 85) {
                    shadowCount += 1;
                } else if (lum <= 162) {
                    midCount += 1;
                } else {
                    highCount += 1;
                }
                if (lum <= 5) { clipDark += 1; }
                if (lum >= 250) { clipBright += 1; }

                var maxChannel = Math.max(r, g, b);
                var minChannel = Math.min(r, g, b);
                var delta = maxChannel - minChannel;
                var saturation = maxChannel === 0 ? 0 : delta / maxChannel;
                satSum += saturation;
                histSat[Math.min(99, Math.floor(saturation * 100))] += 1;

                if (saturation > 0.15 && maxChannel > 25) {
                    var degree;
                    if (delta === 0) {
                        degree = 0;
                    } else if (maxChannel === r) {
                        degree = 60 * (((g - b) / delta) % 6);
                    } else if (maxChannel === g) {
                        degree = 60 * ((b - r) / delta + 2);
                    } else {
                        degree = 60 * ((r - g) / delta + 4);
                    }
                    if (degree < 0) { degree += 360; }
                    var bin = Math.min(35, Math.floor(degree / 10));
                    histHue[bin] += saturation;
                    hueWeight += saturation;
                }

                var bucket = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
                bucketCounts[bucket] += 1;
                bucketR[bucket] += r;
                bucketG[bucket] += g;
                bucketB[bucket] += b;
            }

            var bucketList = [];
            for (var key = 0; key < 4096; key += 1) {
                var count = bucketCounts[key];
                if (count > 0) {
                    bucketList.push({
                        count: count,
                        r: bucketR[key] / count,
                        g: bucketG[key] / count,
                        b: bucketB[key] / count
                    });
                }
            }
            bucketList.sort(function (a, b) {
                return b.count - a.count;
            });
            var sample = bucketList.slice(0, 24);
            var paletteSize = Math.min(5, sample.length);
            var centers = sample.slice(0, paletteSize).map(function (bucket) {
                return { r: bucket.r, g: bucket.g, b: bucket.b };
            });
            var accum = [];
            for (var iteration = 0; iteration < 10; iteration += 1) {
                accum = centers.map(function () {
                    return { r: 0, g: 0, b: 0, count: 0 };
                });
                sample.forEach(function (bucket) {
                    var nearest = 0;
                    var nearestDistance = Infinity;
                    centers.forEach(function (center, index) {
                        var dr = bucket.r - center.r;
                        var dg = bucket.g - center.g;
                        var db = bucket.b - center.b;
                        var distance = dr * dr + dg * dg + db * db;
                        if (distance < nearestDistance) {
                            nearestDistance = distance;
                            nearest = index;
                        }
                    });
                    accum[nearest].r += bucket.r * bucket.count;
                    accum[nearest].g += bucket.g * bucket.count;
                    accum[nearest].b += bucket.b * bucket.count;
                    accum[nearest].count += bucket.count;
                });
                centers = centers.map(function (center, index) {
                    var entry = accum[index];
                    if (!entry.count) {
                        return center;
                    }
                    return {
                        r: entry.r / entry.count,
                        g: entry.g / entry.count,
                        b: entry.b / entry.count
                    };
                });
            }
            var palette = centers.map(function (center, index) {
                var entry = accum[index];
                var r = Math.round(center.r);
                var g = Math.round(center.g);
                var b = Math.round(center.b);
                var hsl = rgbToHsl(r, g, b);
                return {
                    r: r,
                    g: g,
                    b: b,
                    hex: rgbToHex(r, g, b),
                    hsl: 'H' + hsl.h + ' S' + hsl.s + ' L' + hsl.l,
                    ratio: (entry ? entry.count : 0) / total
                };
            }).filter(function (entry) {
                return entry.ratio > 0;
            }).sort(function (a, b) {
                return b.ratio - a.ratio;
            });

            var shadowRatio = shadowCount / total;
            var midRatio = midCount / total;
            var highRatio = highCount / total;
            var p1 = histogramPercentile(histLum, total, 0.01);
            var p5 = histogramPercentile(histLum, total, 0.05);
            var p50 = histogramPercentile(histLum, total, 0.5);
            var p95 = histogramPercentile(histLum, total, 0.95);
            var p99 = histogramPercentile(histLum, total, 0.99);
            var span = p95 - p5;
            var rangeName = span > 180 ? '长调' : (span > 110 ? '中长调' : (span > 60 ? '中短调' : '短调'));
            var toneName;
            if (shadowRatio > 0.5) {
                toneName = '低' + (span > 140 ? '长调' : '短调');
            } else if (highRatio > 0.5) {
                toneName = '高' + (span > 140 ? '长调' : '短调');
            } else {
                toneName = rangeName;
            }
            var meanSaturation = satSum / total;
            var saturationName = meanSaturation < 0.18 ? '低饱和' : (meanSaturation > 0.45 ? '高饱和' : '适中');
            var hueGroups = [0, 0, 0, 0, 0, 0, 0, 0];
            for (var hueBin = 0; hueBin < 36; hueBin += 1) {
                hueGroups[hueGroupOf(hueBin * 10 + 5)] += histHue[hueBin];
            }
            var dominantHueGroup = 0;
            for (var groupIndex = 1; groupIndex < hueGroups.length; groupIndex += 1) {
                if (hueGroups[groupIndex] > hueGroups[dominantHueGroup]) {
                    dominantHueGroup = groupIndex;
                }
            }
            var hueName = hueWeight < total * 0.02 ? '近乎无彩' : hueGroupNames[dominantHueGroup];

            var dynamicRange = Math.log2((p99 + 1) / (p1 + 1));

            return {
                total: total,
                hist: { r: histR, g: histG, b: histB, lum: histLum },
                satHist: histSat,
                hueHist: histHue,
                hueWeight: hueWeight,
                palette: palette,
                shadowRatio: shadowRatio,
                midRatio: midRatio,
                highRatio: highRatio,
                clipDark: clipDark / total,
                clipBright: clipBright / total,
                meanSaturation: meanSaturation,
                saturationName: saturationName,
                hueName: hueName,
                toneName: toneName,
                dynamicRange: dynamicRange,
                p50: p50
            };
        };

        var renderHistogram = function (data) {
            if (!analysisHistogram) {
                return;
            }
            var maxValue = 1;
            ['r', 'g', 'b', 'lum'].forEach(function (name) {
                var hist = data.hist[name];
                var smooth = smoothHistogram(hist);
                for (var i = 0; i < smooth.length; i += 1) {
                    if (smooth[i] > maxValue) {
                        maxValue = smooth[i];
                    }
                }
            });
            var pathFor = function (hist) {
                var smooth = smoothHistogram(hist);
                var path = '';
                for (var i = 0; i < 256; i += 1) {
                    var x = i;
                    var y = 95 - (smooth[i] / maxValue) * 92;
                    path += (i === 0 ? 'M' : 'L') + x.toFixed(2) + ',' + y.toFixed(2);
                }
                return path;
            };
            var medianX = data.p50.toFixed(2);
            analysisHistogram.innerHTML =
                '<rect x="0" y="0" width="86" height="96" fill="rgba(255,255,255,0.035)"></rect>' +
                '<rect x="86" y="0" width="77" height="96" fill="rgba(255,255,255,0.02)"></rect>' +
                '<rect x="163" y="0" width="93" height="96" fill="rgba(255,255,255,0.035)"></rect>' +
                '<path d="' + pathFor(data.hist.r) + '" fill="none" stroke="rgb(224,90,90)" stroke-width="1.3" vector-effect="non-scaling-stroke"></path>' +
                '<path d="' + pathFor(data.hist.g) + '" fill="none" stroke="rgb(110,200,140)" stroke-width="1.3" vector-effect="non-scaling-stroke"></path>' +
                '<path d="' + pathFor(data.hist.b) + '" fill="none" stroke="rgb(110,150,230)" stroke-width="1.3" vector-effect="non-scaling-stroke"></path>' +
                '<path d="' + pathFor(data.hist.lum) + '" fill="none" stroke="hsl(41, 65%, 66%)" stroke-width="1.4" vector-effect="non-scaling-stroke"></path>' +
                '<line x1="' + medianX + '" x2="' + medianX + '" y1="4" y2="92" stroke="rgba(255,255,255,0.55)" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"></line>';
        };

        var renderAnalysisCharts = function (data) {
            if (analysisZone) {
                analysisZone.textContent = '';
                for (var zone = 0; zone <= 10; zone += 1) {
                    var cell = document.createElement('span');
                    var value = Math.round((zone / 10) * 255);
                    cell.style.background = 'rgb(' + value + ',' + value + ',' + value + ')';
                    analysisZone.appendChild(cell);
                }
            }

            if (analysisRatioShadow) {
                analysisRatioShadow.style.width = (data.shadowRatio * 100).toFixed(1) + '%';
            }
            if (analysisRatioMid) {
                analysisRatioMid.style.width = (data.midRatio * 100).toFixed(1) + '%';
            }
            if (analysisRatioHigh) {
                analysisRatioHigh.style.width = (data.highRatio * 100).toFixed(1) + '%';
            }
            if (analysisRatioText) {
                analysisRatioText.textContent = '阴影 ' + Math.round(data.shadowRatio * 100) + '% · 中间调 ' + Math.round(data.midRatio * 100) + '% · 高光 ' + Math.round(data.highRatio * 100) + '%';
            }
            if (analysisToneName) {
                analysisToneName.textContent = data.toneName;
            }
            if (analysisDr) {
                analysisDr.textContent = clampNumber(data.dynamicRange, 0, 14).toFixed(1) + ' 档';
            }
            if (analysisP50) {
                analysisP50.textContent = String(data.p50);
            }

            if (analysisPalette) {
                analysisPalette.textContent = '';
                data.palette.slice(0, 5).forEach(function (color) {
                    var row = document.createElement('div');
                    row.className = 'analysis-palette-row';
                    var swatch = document.createElement('span');
                    swatch.className = 'analysis-palette-swatch';
                    swatch.style.background = color.hex;
                    var info = document.createElement('div');
                    info.className = 'analysis-palette-info';
                    var hex = document.createElement('span');
                    hex.className = 'analysis-palette-hex';
                    hex.textContent = color.hex;
                    var hsl = document.createElement('span');
                    hsl.className = 'analysis-palette-hsl';
                    hsl.textContent = color.hsl;
                    var pct = document.createElement('span');
                    pct.className = 'analysis-palette-pct';
                    var percent = color.ratio * 100;
                    pct.textContent = percent >= 1 ? Math.round(percent) + '%' : '<1%';
                    info.appendChild(hex);
                    info.appendChild(hsl);
                    row.appendChild(swatch);
                    row.appendChild(info);
                    row.appendChild(pct);
                    analysisPalette.appendChild(row);
                });
            }

            if (analysisSat) {
                var satMax = 1;
                for (var i = 0; i < data.satHist.length; i += 1) {
                    if (data.satHist[i] > satMax) {
                        satMax = data.satHist[i];
                    }
                }
                var satMarkup = '';
                for (var s = 0; s < data.satHist.length; s += 1) {
                    var satHeight = (data.satHist[s] / satMax) * 45;
                    if (satHeight > 0) {
                        satMarkup += '<rect x="' + s + '" y="' + (48 - satHeight).toFixed(2) + '" width="0.86" height="' + satHeight.toFixed(2) + '" fill="rgba(255,255,255,0.5)"></rect>';
                    }
                }
                var meanX = (data.meanSaturation * 100).toFixed(2);
                analysisSat.innerHTML = satMarkup +
                    '<line x1="' + meanX + '" x2="' + meanX + '" y1="0" y2="48" stroke="rgba(255,255,255,0.6)" stroke-width="0.8" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"></line>';
            }
            if (analysisSatName) {
                analysisSatName.textContent = data.saturationName;
            }

            if (analysisHue) {
                var hueMax = 1;
                for (var h = 0; h < data.hueHist.length; h += 1) {
                    if (data.hueHist[h] > hueMax) {
                        hueMax = data.hueHist[h];
                    }
                }
                var hueMarkup = '';
                for (var bin = 0; bin < data.hueHist.length; bin += 1) {
                    var hueHeight = (data.hueHist[bin] / hueMax) * 45;
                    if (hueHeight > 0) {
                        hueMarkup += '<rect x="' + (bin * 10) + '" y="' + (48 - hueHeight).toFixed(2) + '" width="9.2" height="' + hueHeight.toFixed(2) + '" fill="hsl(' + (bin * 10 + 5) + ' 72% 58%)" opacity="0.82"></rect>';
                    }
                }
                analysisHue.innerHTML = hueMarkup;
            }
            if (analysisHueName) {
                analysisHueName.textContent = data.hueName;
            }
        };

        var showAnalysisStatus = function () {
            if (lightboxAnalysisStatus) {
                lightboxAnalysisStatus.hidden = false;
            }
            if (lightboxAnalysisContent) {
                lightboxAnalysisContent.hidden = true;
            }
            if (lightboxAnalysisError) {
                lightboxAnalysisError.hidden = true;
            }
        };

        var showAnalysisError = function () {
            if (lightboxAnalysisStatus) {
                lightboxAnalysisStatus.hidden = true;
            }
            if (lightboxAnalysisContent) {
                lightboxAnalysisContent.hidden = true;
            }
            if (lightboxAnalysisError) {
                lightboxAnalysisError.hidden = false;
            }
        };

        var renderAnalysis = function (data) {
            if (lightboxAnalysisStatus) {
                lightboxAnalysisStatus.hidden = true;
            }
            if (lightboxAnalysisError) {
                lightboxAnalysisError.hidden = true;
            }
            if (lightboxAnalysisContent) {
                lightboxAnalysisContent.hidden = false;
            }
            renderHistogram(data);
            renderAnalysisCharts(data);
        };

        var requestAnalysis = function (card) {
            if (!card || !lightboxAnalysis) {
                return;
            }
            var sequence = ++analysisSeq;
            var key = thumbnailUrl(card);
            if (analysisCache[key]) {
                renderAnalysis(analysisCache[key]);
                return;
            }
            showAnalysisStatus();
            var image = new Image();
            image.decoding = 'async';
            image.onload = function () {
                if (sequence !== analysisSeq) {
                    return;
                }
                try {
                    var result = computeImageAnalysis(image);
                    analysisCache[key] = result;
                    renderAnalysis(result);
                } catch (error) {
                    showAnalysisError();
                }
            };
            image.onerror = function () {
                if (sequence === analysisSeq) {
                    showAnalysisError();
                }
            };
            image.src = key;
        };

        var setAnalysisOpen = function (open, focusTarget) {
            if (!lightboxAnalysisTrigger || !lightboxAnalysis) {
                return;
            }
            analysisOpen = !!open;
            lightboxAnalysisTrigger.hidden = analysisOpen;
            lightboxAnalysis.hidden = !analysisOpen;
            lightboxAnalysisTrigger.setAttribute('aria-expanded', analysisOpen ? 'true' : 'false');
            lightbox.classList.toggle('is-analysis-open', analysisOpen);
            if (analysisOpen) {
                if (lightboxPanel) {
                    lightboxPanel.scrollTop = 0;
                }
                requestAnalysis(lightboxCards[lightboxIndex]);
                if (focusTarget === 'collapse' && lightboxAnalysisCollapse) {
                    lightboxAnalysisCollapse.focus({ preventScroll: true });
                }
            } else if (focusTarget === 'trigger' && lightboxAnalysisTrigger) {
                lightboxAnalysisTrigger.focus({ preventScroll: true });
            }
        };

        var resetAnalysis = function () {
            analysisSeq += 1;
            analysisOpen = false;
            if (lightboxAnalysisTrigger) {
                lightboxAnalysisTrigger.hidden = false;
                lightboxAnalysisTrigger.setAttribute('aria-expanded', 'false');
            }
            if (lightboxAnalysis) {
                lightboxAnalysis.hidden = true;
            }
            lightbox.classList.remove('is-analysis-open');
            if (lightboxAnalysisStatus) {
                lightboxAnalysisStatus.hidden = true;
            }
            if (lightboxAnalysisContent) {
                lightboxAnalysisContent.hidden = true;
            }
            if (lightboxAnalysisError) {
                lightboxAnalysisError.hidden = true;
            }
        };

        /* ===== Magnify / pan / pinch ===== */

        var updateZoomButton = function () {
            if (!lightboxMagnify) {
                return;
            }
            lightboxMagnify.setAttribute('aria-pressed', zoomActive ? 'true' : 'false');
            lightboxMagnify.setAttribute('aria-label', zoomActive ? '还原图片' : '放大图片');
        };

        var applyZoomTransform = function () {
            lightboxImage.style.transform = 'translate3d(' + zoomX.toFixed(2) + 'px, ' + zoomY.toFixed(2) + 'px, 0) scale(' + zoomScale.toFixed(4) + ')';
        };

        var clampZoomPosition = function () {
            var figureWidth = lightboxFigure ? lightboxFigure.clientWidth : 0;
            var figureHeight = lightboxFigure ? lightboxFigure.clientHeight : 0;
            var maxX = Math.max(0, (zoomBaseWidth * zoomScale - figureWidth) / 2);
            var maxY = Math.max(0, (zoomBaseHeight * zoomScale - figureHeight) / 2);
            zoomX = clampNumber(zoomX, -maxX, maxX);
            zoomY = clampNumber(zoomY, -maxY, maxY);
        };

        var enterZoom = function (scale) {
            if (lightboxClosing || !lightbox.classList.contains('is-open') || fullscreenActive) {
                return;
            }
            if (autoplayOn) {
                stopAutoplay();
            }
            if (!zoomActive) {
                zoomActive = true;
                zoomScale = 1;
                zoomX = 0;
                zoomY = 0;
                lightbox.classList.add('is-zoomed');
                void lightbox.offsetWidth;
                zoomBaseWidth = lightboxImage.offsetWidth;
                zoomBaseHeight = lightboxImage.offsetHeight;
                updateZoomButton();
            }
            zoomScale = clampNumber(scale || 2, 1, 4);
            zoomX = 0;
            zoomY = 0;
            clampZoomPosition();
            applyZoomTransform();
        };

        var exitZoom = function () {
            if (!zoomActive) {
                return;
            }
            zoomActive = false;
            zoomScale = 1;
            zoomX = 0;
            zoomY = 0;
            panState = null;
            pinchState = null;
            swipeState = null;
            lightbox.classList.remove('is-zoomed', 'is-panning');
            lightboxImage.style.transform = '';
            updateZoomButton();
        };

        var zoomAroundPoint = function (nextScale, clientX, clientY) {
            if (!zoomActive) {
                return;
            }
            var rect = lightboxFigure.getBoundingClientRect();
            var centerX = rect.left + rect.width / 2;
            var centerY = rect.top + rect.height / 2;
            var pointerX = clientX - centerX;
            var pointerY = clientY - centerY;
            var baseX = (pointerX - zoomX) / zoomScale;
            var baseY = (pointerY - zoomY) / zoomScale;
            zoomScale = clampNumber(nextScale, 1, 4);
            zoomX = pointerX - baseX * zoomScale;
            zoomY = pointerY - baseY * zoomScale;
            clampZoomPosition();
            applyZoomTransform();
        };

        var pointerList = function () {
            return Object.keys(activePointers).map(function (id) {
                return {
                    id: Number(id),
                    x: activePointers[id].x,
                    y: activePointers[id].y
                };
            });
        };

        var currentPinch = function () {
            var list = pointerList();
            if (list.length < 2) {
                return null;
            }
            var first = list[0];
            var second = list[1];
            var dx = first.x - second.x;
            var dy = first.y - second.y;
            return {
                distance: Math.sqrt(dx * dx + dy * dy) || 1,
                x: (first.x + second.x) / 2,
                y: (first.y + second.y) / 2
            };
        };

        var startPinch = function () {
            var pinch = currentPinch();
            if (!pinch || !zoomActive) {
                return;
            }
            pinchState = {
                startDistance: pinch.distance,
                startScale: zoomScale,
                startX: zoomX,
                startY: zoomY,
                startClientX: pinch.x,
                startClientY: pinch.y,
                rect: lightboxFigure.getBoundingClientRect()
            };
            panState = null;
            lightbox.classList.add('is-panning');
        };

        var updatePinch = function () {
            var pinch = currentPinch();
            if (!pinch || !pinchState) {
                return;
            }
            var rect = lightboxFigure.getBoundingClientRect();
            var nextScale = clampNumber(pinchState.startScale * (pinch.distance / pinchState.startDistance), 1, 4);
            var startCenterX = pinchState.rect.left + pinchState.rect.width / 2;
            var startCenterY = pinchState.rect.top + pinchState.rect.height / 2;
            var baseX = ((pinchState.startClientX - startCenterX) - pinchState.startX) / pinchState.startScale;
            var baseY = ((pinchState.startClientY - startCenterY) - pinchState.startY) / pinchState.startScale;
            var centerX = rect.left + rect.width / 2;
            var centerY = rect.top + rect.height / 2;
            zoomScale = nextScale;
            zoomX = (pinch.x - centerX) - baseX * nextScale;
            zoomY = (pinch.y - centerY) - baseY * nextScale;
            clampZoomPosition();
            applyZoomTransform();
        };

        var startPan = function (pointerId, clientX, clientY) {
            panState = {
                id: pointerId,
                x: clientX,
                y: clientY,
                startX: zoomX,
                startY: zoomY
            };
            lightbox.classList.add('is-panning');
        };

        /* ===== Image switching and thumbnails ===== */

        var renderThumbnails = function () {
            if (!lightboxStrip) {
                return;
            }
            lightboxStrip.textContent = '';
            lightboxCards.forEach(function (card, index) {
                var button = document.createElement('button');
                button.type = 'button';
                button.className = 'lightbox__thumb';
                button.setAttribute('aria-label', '查看第 ' + (index + 1) + ' 张：' + (card.getAttribute('data-title') || '照片'));
                button.setAttribute('aria-current', 'false');
                var image = document.createElement('img');
                image.src = thumbnailUrl(card);
                image.alt = '';
                image.loading = 'lazy';
                image.decoding = 'async';
                button.appendChild(image);
                button.addEventListener('click', function () {
                    showLightboxAt(index, true);
                });
                lightboxStrip.appendChild(button);
            });
        };

        var updateThumbnails = function () {
            if (!lightboxStrip) {
                return;
            }
            var activeThumb = null;
            Array.prototype.forEach.call(lightboxStrip.children, function (thumb, index) {
                var active = index === lightboxIndex;
                thumb.classList.toggle('is-active', active);
                if (active) {
                    thumb.setAttribute('aria-current', 'true');
                    activeThumb = thumb;
                } else {
                    thumb.setAttribute('aria-current', 'false');
                }
            });
            if (activeThumb && activeThumb.scrollIntoView) {
                activeThumb.scrollIntoView({ block: 'nearest', inline: 'center' });
            }
        };

        var preloadNeighbors = function () {
            if (lightboxCards.length < 2) {
                return;
            }
            var previous = lightboxCards[(lightboxIndex - 1 + lightboxCards.length) % lightboxCards.length];
            var next = lightboxCards[(lightboxIndex + 1) % lightboxCards.length];
            [previous, next].forEach(function (card) {
                if (!card) {
                    return;
                }
                var image = new Image();
                image.src = card.getAttribute('data-full') || '';
            });
        };

        var renderLightbox = function (animate, skipSource) {
            var card = lightboxCards[lightboxIndex];
            if (!card) {
                return;
            }
            fullImageToken += 1;
            var title = card.getAttribute('data-title') || '照片';
            var source = card.getAttribute('data-full') || '';
            if (!skipSource && lightboxImage.getAttribute('src') !== source) {
                lightboxImage.src = source;
            }
            lightboxImage.alt = title;
            lightboxBackdropImage.src = thumbnailUrl(card);
            renderInfo(card);
            lightboxCounter.textContent = padNumber(lightboxIndex + 1) + ' / ' + padNumber(lightboxCards.length);

            var single = lightboxCards.length < 2;
            if (lightboxPrev) {
                lightboxPrev.hidden = single;
            }
            if (lightboxNext) {
                lightboxNext.hidden = single;
            }
            if (lightboxPlay) {
                lightboxPlay.hidden = single;
            }
            updateThumbnails();
            preloadNeighbors();
            if (analysisOpen) {
                requestAnalysis(card);
            }

            if (animate && !reduceMotion && lightboxImage.animate) {
                lightboxImage.animate([
                    { opacity: 0.35 },
                    { opacity: 1 }
                ], { duration: 350, easing: 'ease-out' });
            }
        };

        var startAutoplayProgress = function () {
            if (!lightboxProgressFill) {
                return;
            }
            lightboxProgressFill.classList.remove('is-running');
            void lightboxProgressFill.offsetWidth;
            lightboxProgressFill.classList.add('is-running');
        };

        var stopAutoplay = function () {
            autoplayOn = false;
            if (autoplayTimer) {
                clearInterval(autoplayTimer);
                autoplayTimer = null;
            }
            lightbox.classList.remove('is-autoplaying');
            if (lightboxProgressFill) {
                lightboxProgressFill.classList.remove('is-running');
            }
            if (lightboxPlay) {
                lightboxPlay.setAttribute('aria-pressed', 'false');
                lightboxPlay.setAttribute('aria-label', '自动播放');
            }
        };

        var resetAutoplayTimer = function () {
            if (!autoplayOn) {
                return;
            }
            if (autoplayTimer) {
                clearInterval(autoplayTimer);
            }
            autoplayTimer = setInterval(function () {
                showLightboxAt(lightboxIndex + 1, true);
            }, autoplayDelay);
            startAutoplayProgress();
        };

        var startAutoplay = function () {
            if (lightboxCards.length < 2 || zoomActive || fullscreenActive) {
                return;
            }
            stopAutoplay();
            autoplayOn = true;
            lightbox.classList.add('is-autoplaying');
            if (lightboxPlay) {
                lightboxPlay.setAttribute('aria-pressed', 'true');
                lightboxPlay.setAttribute('aria-label', '暂停自动播放');
            }
            resetAutoplayTimer();
        };

        var showLightboxAt = function (index, animate) {
            if (!lightboxCards.length || zoomActive) {
                return;
            }
            lightboxIndex = ((index % lightboxCards.length) + lightboxCards.length) % lightboxCards.length;
            renderLightbox(animate !== false);
            if (autoplayOn) {
                resetAutoplayTimer();
            }
        };

        /* ===== Fullscreen (image-first immersive view) ===== */

        var stopIdleTimer = function () {
            if (idleTimer) {
                clearTimeout(idleTimer);
                idleTimer = null;
            }
            idleActive = false;
            lightbox.classList.remove('is-idle');
        };

        var scheduleIdle = function () {
            if (!fullscreenActive) {
                return;
            }
            if (idleTimer) {
                clearTimeout(idleTimer);
            }
            idleTimer = window.setTimeout(function () {
                idleTimer = null;
                if (fullscreenActive && lightbox.classList.contains('is-open') && !lightboxClosing) {
                    idleActive = true;
                    lightbox.classList.add('is-idle');
                }
            }, 3000);
        };

        var wakeFullscreen = function () {
            if (!fullscreenActive) {
                return;
            }
            idleActive = false;
            lightbox.classList.remove('is-idle');
            scheduleIdle();
        };

        var syncFullscreenButton = function () {
            if (!lightboxFullscreen) {
                return;
            }
            lightboxFullscreen.setAttribute('aria-pressed', fullscreenActive ? 'true' : 'false');
            lightboxFullscreen.setAttribute('aria-label', fullscreenActive ? '退出全屏' : '全屏查看');
        };

        var setFullscreenUI = function (active) {
            var next = !!active;
            if (fullscreenActive === next) {
                syncFullscreenButton();
                return;
            }
            fullscreenActive = next;
            lightbox.classList.toggle('is-fullscreen', fullscreenActive);
            syncFullscreenButton();
            if (fullscreenActive) {
                if (zoomActive) {
                    exitZoom();
                }
                scheduleIdle();
            } else {
                stopIdleTimer();
            }
        };

        var exitFullscreen = function () {
            if (document.fullscreenElement === lightbox && document.exitFullscreen) {
                document.exitFullscreen().catch(function () {
                    setFullscreenUI(false);
                });
                if (!fullscreenActive) {
                    setFullscreenUI(false);
                }
            } else {
                setFullscreenUI(false);
            }
        };

        var clearLightboxImageMotion = function () {
            window.clearTimeout(introTimer);
            introTimer = null;
            lightbox.classList.remove('is-intro', 'is-closing');
            lightboxImage.style.removeProperty('transition');
            lightboxImage.style.removeProperty('transform');
            lightboxImage.style.removeProperty('transform-origin');
            lightboxImage.style.removeProperty('width');
            lightboxImage.style.removeProperty('height');
            lightboxImage.style.removeProperty('opacity');
        };

        var loadFullLightboxImage = function (card) {
            if (!card) {
                return;
            }
            var token = ++fullImageToken;
            var fullSrc = card.getAttribute('data-full') || '';
            if (!fullSrc || lightboxImage.getAttribute('src') === fullSrc) {
                return;
            }
            var loader = new Image();
            loader.onload = function () {
                if (token !== fullImageToken || lightbox.hidden || !lightbox.classList.contains('is-open')) {
                    return;
                }
                lightboxImage.src = fullSrc;
            };
            loader.src = fullSrc;
        };

        var openLightbox = function (card) {
            if (!card || !lightbox.hidden) {
                return;
            }
            clearTimeout(lightboxCloseTimer);
            clearLightboxImageMotion();
            lightboxClosing = false;
            lightboxCards = getVisibleCards();
            lightboxIndex = lightboxCards.indexOf(card);
            if (lightboxIndex < 0) {
                return;
            }
            lastFocused = document.activeElement;
            stopAutoplay();
            if (zoomActive) {
                exitZoom();
            }
            if (fullscreenActive || document.fullscreenElement === lightbox) {
                if (document.fullscreenElement === lightbox && document.exitFullscreen) {
                    document.exitFullscreen().catch(function () {});
                }
                setFullscreenUI(false);
            }
            resetAnalysis();
            renderThumbnails();

            var originImage = card.querySelector('.photo-card__image');
            var originRect = originImage ? originImage.getBoundingClientRect() : null;
            var originSource = originImage ? (originImage.currentSrc || originImage.src) : '';
            var canAnimate = !reduceMotion && originRect && originRect.width > 0 && originRect.height > 0 && originSource;
            var fullSource = card.getAttribute('data-full') || '';

            lightbox.classList.remove('is-open');
            if (canAnimate) {
                lightbox.classList.add('is-intro');
            }
            lightbox.hidden = false;
            body.classList.add('lightbox-open');
            renderLightbox(false, true);
            lightboxImage.src = canAnimate ? originSource : fullSource;
            lightboxImage.alt = card.getAttribute('data-title') || '照片';
            if (lightboxClose) {
                lightboxClose.focus();
            }

            var token = ++introToken;
            var openWithFullImage = function () {
                if (token !== introToken || lightbox.hidden) {
                    return;
                }
                lightbox.classList.remove('is-intro');
                lightbox.classList.add('is-open');
                lightboxImage.src = fullSource;
                loadFullLightboxImage(card);
            };

            if (!canAnimate) {
                void lightbox.offsetWidth;
                requestAnimationFrame(function () {
                    if (token === introToken && !lightbox.hidden) {
                        lightbox.classList.add('is-open');
                    }
                });
                return;
            }

            var beginFlip = function () {
                if (token !== introToken || lightbox.hidden || lightboxClosing) {
                    return;
                }
                void lightboxImage.offsetWidth;
                var targetRect = lightboxImage.getBoundingClientRect();
                if (targetRect.width <= 0 || targetRect.height <= 0) {
                    openWithFullImage();
                    return;
                }
                var dx = originRect.left - targetRect.left;
                var dy = originRect.top - targetRect.top;
                var scaleX = originRect.width / targetRect.width;
                var scaleY = originRect.height / targetRect.height;
                lightboxImage.style.transformOrigin = '0 0';
                lightboxImage.style.transition = 'none';
                lightboxImage.style.transform = 'translate(' + dx + 'px, ' + dy + 'px) scale(' + scaleX + ', ' + scaleY + ')';
                void lightboxImage.offsetWidth;
                lightboxImage.style.transition = 'transform 420ms cubic-bezier(0.22, 0.75, 0.2, 1)';
                lightbox.classList.add('is-open');
                lightboxImage.style.transform = '';

                var finished = false;
                var finish = function () {
                    if (finished) {
                        return;
                    }
                    finished = true;
                    lightboxImage.removeEventListener('transitionend', onTransitionEnd);
                    window.clearTimeout(introTimer);
                    introTimer = null;
                    if (token !== introToken) {
                        return;
                    }
                    lightboxImage.style.removeProperty('transition');
                    lightboxImage.style.removeProperty('transform');
                    lightboxImage.style.removeProperty('transform-origin');
                    lightbox.classList.remove('is-intro');
                    loadFullLightboxImage(card);
                };
                var onTransitionEnd = function (event) {
                    if (event.target !== lightboxImage || event.propertyName !== 'transform') {
                        return;
                    }
                    finish();
                };
                lightboxImage.addEventListener('transitionend', onTransitionEnd);
                introTimer = window.setTimeout(finish, 520);
            };

            if (lightboxImage.complete && lightboxImage.naturalWidth > 0) {
                requestAnimationFrame(beginFlip);
            } else {
                var started = false;
                var onLoad = function () {
                    if (started) {
                        return;
                    }
                    started = true;
                    lightboxImage.removeEventListener('load', onLoad);
                    requestAnimationFrame(beginFlip);
                };
                lightboxImage.addEventListener('load', onLoad);
                introTimer = window.setTimeout(function () {
                    if (started) {
                        return;
                    }
                    started = true;
                    lightboxImage.removeEventListener('load', onLoad);
                    openWithFullImage();
                }, 300);
            }
        };

        var closeLightbox = function () {
            if (lightbox.hidden || lightboxClosing) {
                return;
            }
            lightboxClosing = true;
            window.clearTimeout(introTimer);
            introTimer = null;
            introToken += 1;
            fullImageToken += 1;
            stopAutoplay();
            stopIdleTimer();
            if (document.fullscreenElement === lightbox && document.exitFullscreen) {
                document.exitFullscreen().catch(function () {});
            }
            lightbox.classList.remove('is-intro');
            var card = lightboxCards[lightboxIndex];
            var cardImage = card ? card.querySelector('.photo-card__image') : null;

            var finalize = function () {
                lightbox.hidden = true;
                lightboxClosing = false;
                body.classList.remove('lightbox-open');
                clearLightboxImageMotion();
                lightboxImage.removeAttribute('src');
                lightboxBackdropImage.removeAttribute('src');
                if (lightboxStrip) {
                    lightboxStrip.textContent = '';
                }
                if (zoomActive) {
                    exitZoom();
                }
                if (fullscreenActive) {
                    setFullscreenUI(false);
                }
                resetAnalysis();
                if (lastFocused && document.contains(lastFocused)) {
                    lastFocused.focus();
                }
            };

            if (!reduceMotion && !zoomActive && !fullscreenActive && cardImage && lightbox.classList.contains('is-open') && lightboxImage.getAttribute('src')) {
                var targetRect = cardImage.getBoundingClientRect();
                var currentRect = lightboxImage.getBoundingClientRect();
                var onScreen = targetRect.width > 0 && targetRect.height > 0
                    && targetRect.right > 0 && targetRect.bottom > 0
                    && targetRect.left < window.innerWidth && targetRect.top < window.innerHeight;
                if (onScreen && currentRect.width > 0 && currentRect.height > 0) {
                    var dx = targetRect.left - currentRect.left;
                    var dy = targetRect.top - currentRect.top;
                    var scaleX = targetRect.width / currentRect.width;
                    var scaleY = targetRect.height / currentRect.height;
                    lightbox.classList.add('is-closing');
                    lightboxImage.style.transformOrigin = '0 0';
                    lightboxImage.style.transition = 'none';
                    lightboxImage.style.transform = '';
                    void lightboxImage.offsetWidth;
                    lightboxImage.style.transition = 'transform 340ms cubic-bezier(0.22, 0.75, 0.2, 1)';
                    lightboxImage.style.transform = 'translate(' + dx + 'px, ' + dy + 'px) scale(' + scaleX + ', ' + scaleY + ')';
                    lightbox.classList.remove('is-open');

                    var done = false;
                    var finishCollapse = function () {
                        if (done) {
                            return;
                        }
                        done = true;
                        lightboxImage.removeEventListener('transitionend', onCollapseEnd);
                        window.clearTimeout(introTimer);
                        introTimer = null;
                        window.clearTimeout(lightboxCloseTimer);
                        finalize();
                    };
                    var onCollapseEnd = function (event) {
                        if (event.target !== lightboxImage || event.propertyName !== 'transform') {
                            return;
                        }
                        finishCollapse();
                    };
                    lightboxImage.addEventListener('transitionend', onCollapseEnd);
                    introTimer = window.setTimeout(finishCollapse, 440);
                    return;
                }
            }

            lightbox.classList.remove('is-open');
            lightboxCloseTimer = window.setTimeout(finalize, reduceMotion ? 0 : 380);
        };

        var trapLightboxFocus = function (event) {
            if (event.key !== 'Tab' || !lightboxDialog) {
                return;
            }
            var focusable = Array.prototype.slice.call(lightboxDialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (element) {
                return !element.disabled && !element.hidden && element.getClientRects().length > 0;
            });
            if (!focusable.length) {
                return;
            }
            var first = focusable[0];
            var last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };

        var preloadCardImage = function (card) {
            if (!card || card.dataset.fullPreloaded) {
                return;
            }
            card.dataset.fullPreloaded = 'true';
            var preload = new Image();
            preload.src = card.getAttribute('data-full') || '';
        };

        document.addEventListener('pointerover', function (event) {
            preloadCardImage(event.target.closest('.photo-card'));
        });
        document.addEventListener('focusin', function (event) {
            preloadCardImage(event.target.closest('.photo-card'));
        });

        document.addEventListener('click', function (event) {
            var card = event.target.closest('.photo-card');
            if (!card || lightbox.hidden === false) {
                return;
            }
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                return;
            }
            openLightbox(card);
        });

        if (lightboxClose) {
            lightboxClose.addEventListener('click', closeLightbox);
        }
        if (lightboxScrim) {
            lightboxScrim.addEventListener('click', closeLightbox);
        }
        if (lightboxPrev) {
            lightboxPrev.addEventListener('click', function () {
                showLightboxAt(lightboxIndex - 1, true);
            });
        }
        if (lightboxNext) {
            lightboxNext.addEventListener('click', function () {
                showLightboxAt(lightboxIndex + 1, true);
            });
        }
        if (lightboxPlay) {
            lightboxPlay.addEventListener('click', function () {
                if (autoplayOn) {
                    stopAutoplay();
                } else {
                    startAutoplay();
                }
            });
        }
        if (lightboxMagnify) {
            lightboxMagnify.addEventListener('click', function (event) {
                event.stopPropagation();
                if (fullscreenActive) {
                    return;
                }
                if (zoomActive) {
                    exitZoom();
                } else {
                    enterZoom(2);
                }
            });
        }
        if (lightboxFullscreen) {
            lightboxFullscreen.addEventListener('click', function (event) {
                event.stopPropagation();
                if (fullscreenActive) {
                    exitFullscreen();
                    return;
                }
                setFullscreenUI(true);
                if (lightbox.requestFullscreen) {
                    try {
                        var request = lightbox.requestFullscreen();
                        if (request && request.catch) {
                            request.catch(function () {
                                // Native fullscreen unavailable or denied: the CSS immersive view still works.
                            });
                        }
                    } catch (error) {
                        // Keep the CSS immersive view.
                    }
                }
            });
            document.addEventListener('fullscreenchange', function () {
                if (lightbox.hidden || lightboxClosing) {
                    return;
                }
                var active = document.fullscreenElement === lightbox;
                if (active) {
                    setFullscreenUI(true);
                } else if (fullscreenActive) {
                    setFullscreenUI(false);
                }
            });
        }
        if (lightboxAnalysisTrigger) {
            lightboxAnalysisTrigger.addEventListener('click', function () {
                setAnalysisOpen(true, 'collapse');
            });
        }
        if (lightboxAnalysisCollapse) {
            lightboxAnalysisCollapse.addEventListener('click', function () {
                setAnalysisOpen(false, 'trigger');
            });
        }

        document.addEventListener('keydown', function (event) {
            if (lightbox.hidden) {
                return;
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                if (zoomActive) {
                    exitZoom();
                    return;
                }
                if (fullscreenActive || document.fullscreenElement) {
                    exitFullscreen();
                    return;
                }
                closeLightbox();
            } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                if (zoomActive) {
                    return;
                }
                event.preventDefault();
                showLightboxAt(lightboxIndex + (event.key === 'ArrowRight' ? 1 : -1), true);
            } else {
                trapLightboxFocus(event);
            }
        });

        document.addEventListener('keydown', function () {
            if (fullscreenActive && !lightbox.hidden) {
                wakeFullscreen();
            }
        });

        lightbox.addEventListener('pointermove', function () {
            if (fullscreenActive) {
                wakeFullscreen();
            }
        }, { passive: true });
        lightbox.addEventListener('pointerdown', function () {
            if (fullscreenActive) {
                wakeFullscreen();
            }
        });
        lightbox.addEventListener('wheel', function () {
            if (fullscreenActive) {
                wakeFullscreen();
            }
        }, { passive: true });

        if (lightboxFigure) {
            lightboxFigure.addEventListener('wheel', function (event) {
                if (lightbox.hidden || lightboxClosing || fullscreenActive) {
                    return;
                }
                event.preventDefault();
                var delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
                if (!zoomActive) {
                    if (delta < 0) {
                        enterZoom(2);
                    }
                    return;
                }
                var nextScale = clampNumber(zoomScale * Math.exp(-delta * 0.0015), 1, 4);
                if (nextScale <= 1.001) {
                    exitZoom();
                } else {
                    zoomAroundPoint(nextScale, event.clientX, event.clientY);
                }
            }, { passive: false });

            lightboxFigure.addEventListener('dblclick', function (event) {
                if (lightbox.hidden || lightboxClosing || fullscreenActive) {
                    return;
                }
                event.preventDefault();
                if (zoomActive) {
                    exitZoom();
                } else {
                    enterZoom(2);
                }
            });

            lightboxFigure.addEventListener('pointerdown', function (event) {
                if (lightbox.hidden || lightboxClosing) {
                    return;
                }
                if (event.pointerType === 'mouse' && event.button !== 0) {
                    return;
                }
                activePointers[event.pointerId] = { x: event.clientX, y: event.clientY };
                try {
                    lightboxFigure.setPointerCapture(event.pointerId);
                } catch (error) {
                    // Pointer capture is a progressive enhancement.
                }
                if (zoomActive) {
                    event.preventDefault();
                    if (pointerList().length >= 2) {
                        startPinch();
                    } else {
                        startPan(event.pointerId, event.clientX, event.clientY);
                    }
                } else if (event.pointerType !== 'mouse') {
                    swipeState = { id: event.pointerId, x: event.clientX, y: event.clientY };
                }
            });

            lightboxFigure.addEventListener('pointermove', function (event) {
                if (!activePointers[event.pointerId]) {
                    return;
                }
                activePointers[event.pointerId] = { x: event.clientX, y: event.clientY };
                if (!zoomActive) {
                    return;
                }
                if (pinchState && pointerList().length >= 2) {
                    updatePinch();
                    return;
                }
                if (panState && panState.id === event.pointerId) {
                    event.preventDefault();
                    zoomX = panState.startX + (event.clientX - panState.x);
                    zoomY = panState.startY + (event.clientY - panState.y);
                    clampZoomPosition();
                    applyZoomTransform();
                }
            });

            var finishPointer = function (event) {
                if (!activePointers[event.pointerId]) {
                    return;
                }
                delete activePointers[event.pointerId];
                try {
                    if (lightboxFigure.hasPointerCapture && lightboxFigure.hasPointerCapture(event.pointerId)) {
                        lightboxFigure.releasePointerCapture(event.pointerId);
                    }
                } catch (error) {
                    // Ignore pointer capture release failures.
                }
                if (pinchState) {
                    if (pointerList().length < 2) {
                        pinchState = null;
                        panState = null;
                        lightbox.classList.remove('is-panning');
                        if (zoomActive && zoomScale <= 1.02) {
                            exitZoom();
                        } else if (zoomActive && pointerList().length === 1) {
                            var remaining = pointerList()[0];
                            startPan(remaining.id, remaining.x, remaining.y);
                        }
                    }
                    return;
                }
                if (panState && panState.id === event.pointerId) {
                    panState = null;
                    lightbox.classList.remove('is-panning');
                    return;
                }
                if (swipeState && swipeState.id === event.pointerId) {
                    var dx = event.clientX - swipeState.x;
                    var dy = event.clientY - swipeState.y;
                    swipeState = null;
                    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                        showLightboxAt(lightboxIndex + (dx < 0 ? 1 : -1), true);
                    }
                }
            };

            lightboxFigure.addEventListener('pointerup', finishPointer);
            lightboxFigure.addEventListener('pointercancel', finishPointer);
        }

        lightboxImage.addEventListener('load', function () {
            if (zoomActive && !lightbox.hidden) {
                zoomBaseWidth = lightboxImage.offsetWidth;
                zoomBaseHeight = lightboxImage.offsetHeight;
                clampZoomPosition();
                applyZoomTransform();
            }
        });

        window.addEventListener('resize', function () {
            if (!zoomActive || lightbox.hidden) {
                return;
            }
            zoomBaseWidth = lightboxImage.offsetWidth;
            zoomBaseHeight = lightboxImage.offsetHeight;
            clampZoomPosition();
            applyZoomTransform();
        }, { passive: true });
    }
    };

    var ready = window.__photosReady;
    if (ready && typeof ready.then === 'function') {
        ready.then(start, function () { start(); });
    } else {
        start();
    }
})();
