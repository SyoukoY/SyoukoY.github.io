(function () {
    'use strict';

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

            var preloadHeroSlide = function (index) {
                if (heroSlides.length < 2) {
                    return;
                }
                var slide = heroSlides[((index % heroSlides.length) + heroSlides.length) % heroSlides.length];
                if (!slide) {
                    return;
                }
                var preloaded = new Image();
                if (slide.srcset) {
                    preloaded.srcset = slide.srcset;
                    preloaded.sizes = '100vw';
                }
                preloaded.src = slide.src;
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
                preloadHeroSlide(currentSlide + 1);
                preloadHeroSlide(currentSlide - 1);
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
            preloadHeroSlide(1);
            preloadHeroSlide(-1);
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
        var lightboxProgressFill = document.getElementById('lightbox-progress-fill');
        var lightboxStrip = document.getElementById('lightbox-strip');
        var lightboxDialog = lightbox.querySelector('.lightbox__dialog');
        var lightboxScrim = lightbox.querySelector('[data-lightbox-close]');
        var lightboxCards = [];
        var lightboxIndex = 0;
        var lastFocused = null;
        var swipeStart = null;
        var lightboxClosing = false;
        var lightboxCloseTimer = null;
        var autoplayOn = false;
        var autoplayTimer = null;
        var autoplayDelay = 5000;

        var padNumber = function (value) {
            return String(value).padStart(2, '0');
        };

        var getVisibleCards = function () {
            return Array.prototype.slice.call(document.querySelectorAll('.photo-card')).filter(function (card) {
                return !card.hidden && card.getClientRects().length > 0;
            });
        };

        var thumbnailUrl = function (card) {
            return (card.getAttribute('data-full') || '').replace('/w_1920/', '/w_640/');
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

        var renderLightbox = function (animate) {
            var card = lightboxCards[lightboxIndex];
            if (!card) {
                return;
            }
            var title = card.getAttribute('data-title') || '照片';
            var source = card.getAttribute('data-full') || '';
            if (lightboxImage.getAttribute('src') !== source) {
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
            if (lightboxCards.length < 2) {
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
            if (!lightboxCards.length) {
                return;
            }
            lightboxIndex = ((index % lightboxCards.length) + lightboxCards.length) % lightboxCards.length;
            renderLightbox(animate !== false);
            if (autoplayOn) {
                resetAutoplayTimer();
            }
        };

        var syncFullscreenButton = function () {
            if (!lightboxFullscreen) {
                return;
            }
            var active = document.fullscreenElement === lightbox;
            lightboxFullscreen.setAttribute('aria-pressed', active ? 'true' : 'false');
            lightboxFullscreen.setAttribute('aria-label', active ? '退出全屏' : '全屏查看');
        };

        var openLightbox = function (card) {
            if (!card || !lightbox.hidden) {
                return;
            }
            clearTimeout(lightboxCloseTimer);
            lightboxClosing = false;
            lightboxCards = getVisibleCards();
            lightboxIndex = lightboxCards.indexOf(card);
            if (lightboxIndex < 0) {
                return;
            }
            lastFocused = document.activeElement;
            stopAutoplay();
            renderThumbnails();
            lightbox.classList.remove('is-open');
            lightbox.hidden = false;
            body.classList.add('lightbox-open');
            renderLightbox(false);
            void lightbox.offsetWidth;
            requestAnimationFrame(function () {
                lightbox.classList.add('is-open');
            });
            if (lightboxClose) {
                lightboxClose.focus();
            }
        };

        var closeLightbox = function () {
            if (lightbox.hidden || lightboxClosing) {
                return;
            }
            lightboxClosing = true;
            stopAutoplay();
            if (document.fullscreenElement === lightbox && document.exitFullscreen) {
                document.exitFullscreen().catch(function () {});
            }
            lightbox.classList.remove('is-open');
            lightboxCloseTimer = window.setTimeout(function () {
                lightbox.hidden = true;
                lightboxClosing = false;
                body.classList.remove('lightbox-open');
                lightboxImage.removeAttribute('src');
                lightboxBackdropImage.removeAttribute('src');
                if (lightboxStrip) {
                    lightboxStrip.textContent = '';
                }
                if (lastFocused && document.contains(lastFocused)) {
                    lastFocused.focus();
                }
            }, reduceMotion ? 0 : 380);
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
        if (lightboxFullscreen) {
            if (!document.fullscreenEnabled) {
                lightboxFullscreen.hidden = true;
            } else {
                lightboxFullscreen.addEventListener('click', function () {
                    if (document.fullscreenElement) {
                        document.exitFullscreen().catch(function () {});
                    } else if (lightbox.requestFullscreen) {
                        lightbox.requestFullscreen().catch(function () {});
                    }
                });
                document.addEventListener('fullscreenchange', syncFullscreenButton);
            }
        }

        document.addEventListener('keydown', function (event) {
            if (lightbox.hidden) {
                return;
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                closeLightbox();
            } else if (event.key === 'ArrowLeft') {
                event.preventDefault();
                showLightboxAt(lightboxIndex - 1, true);
            } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                showLightboxAt(lightboxIndex + 1, true);
            } else {
                trapLightboxFocus(event);
            }
        });

        if (lightboxImage) {
            lightboxImage.addEventListener('pointerdown', function (event) {
                if (event.pointerType === 'mouse') {
                    return;
                }
                swipeStart = { x: event.clientX, y: event.clientY };
            });
            lightboxImage.addEventListener('pointerup', function (event) {
                if (!swipeStart) {
                    return;
                }
                var dx = event.clientX - swipeStart.x;
                var dy = event.clientY - swipeStart.y;
                swipeStart = null;
                if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                    showLightboxAt(lightboxIndex + (dx < 0 ? 1 : -1), true);
                }
            });
            lightboxImage.addEventListener('pointercancel', function () {
                swipeStart = null;
            });
        }
    }
})();
