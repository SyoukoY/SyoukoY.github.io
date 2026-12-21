import meta from './site-meta.json';

export const WIDTHS = [640, 800, 960, 1000, 1200, 1280, 1920, 2560, 3840];
export const FULL_WIDTH = 3840;
export const MAX_VARIANT_BYTES = 12 * 1024 * 1024;
const HASH_RE = /^[A-Za-z0-9_-]{1,48}$/;
const TIME_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;
export const KEY_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

const STRING_FIELDS = {
    alt: 200,
    category: 40,
    time: 30,
    place: 120,
    address: 160,
    location: 60,
    lat: 30,
    lng: 30,
    camera: 80,
    lens: 120,
    focus: 20,
    iso: 20,
    aperture: 20,
    shutter: 20,
};

function shortHash(value) {
    let hash = 2166136261;
    for (const char of String(value)) {
        hash ^= char.codePointAt(0);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
}

export function slugify(value) {
    return String(value || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48)
        .replace(/-+$/g, '');
}

export function locationSlugFor(name) {
    const text = String(name || '').trim();
    if (!text) return '';
    const known = meta.locations.find((location) => location.name === text);
    return known ? known.slug : `loc-${shortHash(text)}`;
}

/** Static fallback categories from the Hugo build (used if D1 is unavailable). */
export function fallbackCategories() {
    return meta.categories;
}

export async function listCategoryRows(env) {
    const result = await env.DB.prepare('SELECT * FROM categories ORDER BY weight ASC, title ASC').all();
    return result.results || [];
}

export function categoryToJson(row) {
    return {
        key: row.key,
        title: row.title || row.key,
        enName: row.en_name || '',
        description: row.description || '',
        weight: Number(row.weight) || 0,
        url: `/gallery/?category=${encodeURIComponent(row.key)}`,
    };
}

export async function listCategories(env) {
    const rows = await listCategoryRows(env);
    return rows.map(categoryToJson);
}

export async function getCategoryRow(env, key) {
    return env.DB.prepare('SELECT * FROM categories WHERE key = ?').bind(key).first();
}

export function validateCategoryInput(input, mode) {
    const source = input && typeof input === 'object' ? input : {};
    const errors = [];
    const values = {};
    if (mode === 'create') {
        const key = String(source.key ?? '').trim();
        if (!KEY_RE.test(key)) errors.push('分类 key 需为小写字母、数字、连字符，且以字母或数字开头');
        values.key = key;
    }
    for (const [field, max] of [['title', 40], ['enName', 120], ['description', 2000]]) {
        const raw = source[field];
        if (mode === 'update' && raw === undefined) {
            values[field] = '';
            continue;
        }
        const text = String(raw ?? '').trim().slice(0, max);
        if (field === 'title' && !text) errors.push('分类名称不能为空');
        values[field] = text;
    }
    const weight = Number(source.weight);
    if (!Number.isInteger(weight) || weight < 0 || weight > 999) errors.push('排序值需为 0–999 的整数');
    values.weight = Number.isInteger(weight) ? weight : 0;
    return { values, errors };
}

export function normalizeTime(value) {
    const match = TIME_RE.exec(String(value || '').trim());
    if (!match) return null;
    return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:${match[6] || '00'}`;
}

function randomHash() {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

/** Validate and normalize photo metadata. 'create' requires dimensions and a hash. */
export function normalizeMeta(input, mode, categories) {
    const source = input && typeof input === 'object' ? input : {};
    const available = categories || [];
    const errors = [];
    const values = {};

    for (const [field, max] of Object.entries(STRING_FIELDS)) {
        const raw = source[field];
        if (mode === 'update' && raw === undefined) {
            if (field === 'alt' || field === 'category' || field === 'time') {
                errors.push(`缺少字段：${field}`);
            } else {
                values[field] = '';
            }
            continue;
        }
        const text = String(raw ?? '').trim().slice(0, max);
        if (field === 'alt' && !text) errors.push('标题不能为空');
        if (field === 'category') {
            if (!text) errors.push('请选择分类');
            else if (available.length && !available.some((category) => category.key === text)) {
                errors.push('分类不存在，请先在后台添加该分类');
            }
        }
        if (field === 'time') {
            const normalized = normalizeTime(text);
            if (normalized === null) errors.push('拍摄时间格式不正确');
            values[field] = normalized ?? '';
            continue;
        }
        values[field] = text;
    }

    if (mode === 'create') {
        const width = Number(source.width);
        const height = Number(source.height);
        if (!Number.isInteger(width) || width < 1 || width > 20000) errors.push('图片宽度无效');
        if (!Number.isInteger(height) || height < 1 || height > 20000) errors.push('图片高度无效');
        values.width = Number.isInteger(width) ? width : 0;
        values.height = Number.isInteger(height) ? height : 0;
        const hash = String(source.hash ?? '').trim();
        values.hash = HASH_RE.test(hash) ? hash : randomHash();
        values.sourceHash = String(source.sourceHash ?? '').trim().slice(0, 128);
        values.published = typeof source.published === 'string' && !Number.isNaN(Date.parse(source.published))
            ? source.published
            : new Date().toISOString();
    }

    values.featured = source.featured === true || source.featured === 1 || source.featured === 'true' || source.featured === '1';
    values.seriesKey = String(source.seriesKey ?? source.series ?? '').trim().slice(0, 64);
    if (values.seriesKey && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(values.seriesKey)) {
        errors.push('专题 key 格式不正确');
    }
    return { values, errors };
}

function dateParts(time) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(time || ''));
    if (!match) return { year: '', dateLabel: '', dateShort: '' };
    return {
        year: match[1],
        dateLabel: `${Number(match[1])}年${Number(match[2])}月${Number(match[3])}日`,
        dateShort: `${match[1]}.${match[2]}.${match[3]}`,
    };
}

export function photoToJson(row, origin, categories) {
    const category = (categories || []).find((item) => item.key === row.category);
    const width = Number(row.width) || 1920;
    const height = Number(row.height) || 1280;
    const orientation = width < height ? 'portrait' : 'landscape';
    const featured = Boolean(row.featured);
    const images = {};
    for (const w of WIDTHS) {
        images[String(w)] = `${origin}/img/photos/w_${w}/${encodeURIComponent(row.slug)}.webp?v=${encodeURIComponent(row.hash)}`;
    }
    const dates = dateParts(row.time);
    return {
        slug: row.slug,
        alt: row.alt || '',
        category: row.category,
        categoryTitle: category ? category.title : row.category,
        categoryUrl: category ? category.url : `/gallery/?category=${encodeURIComponent(row.category)}`,
        time: row.time,
        year: dates.year,
        dateLabel: dates.dateLabel,
        dateShort: dates.dateShort,
        place: row.place || '',
        address: row.address || '',
        location: row.location || '',
        locationSlug: locationSlugFor(row.location),
        lat: row.lat || '',
        lng: row.lng || '',
        camera: row.camera || '',
        lens: row.lens || '',
        focus: row.focus || '',
        iso: row.iso || '',
        aperture: row.aperture || '',
        shutter: row.shutter || '',
        width,
        height,
        hash: row.hash,
        sourceHash: row.source_hash || '',
        published: row.published || '',
        featured,
        seriesKey: row.series_key || '',
        orientation,
        scope: `${featured ? 'featured ' : ''}${orientation}`,
        images,
    };
}

export async function listPhotoRows(env) {
    const result = await env.DB.prepare('SELECT * FROM photos ORDER BY time DESC, created_at DESC, slug ASC').all();
    return result.results || [];
}

export async function getPhotoRow(env, slug) {
    return env.DB.prepare('SELECT * FROM photos WHERE slug = ?').bind(slug).first();
}

export async function uniqueSlug(env, base) {
    const stem = slugify(base).slice(0, 48) || `photo-${Date.now().toString(36)}`;
    let candidate = stem;
    for (let suffix = 2; suffix < 200; suffix += 1) {
        const existing = await env.DB.prepare('SELECT 1 AS found FROM photos WHERE slug = ?').bind(candidate).first();
        if (!existing) return candidate;
        candidate = `${stem.slice(0, 56)}-${suffix}`;
    }
    throw new Error('无法生成唯一的 slug');
}

export function photoObjectKeys(slug) {
    return WIDTHS.map((w) => `photos/w_${w}/${slug}.webp`);
}

export const DEFAULT_SETTINGS = Object.freeze({
    siteTitle: '月球上见面',
    heroKicker: 'DARKROOM ARCHIVE · 月球上见面',
    heroTitle: '月球上见面',
    heroSubtitle: '我希望我的照片能够治愈你',
    bio: '我希望我的照片能够治愈你',
    description: '月球上见面的摄影作品集',
    aboutTitle: '月球上见面',
    aboutContent: '<h2>关于我</h2><p>这里是「月球上见面」的摄影作品集。</p><p>关于我和摄影的故事还在整理中，之后会补上。</p><h2>关于本站</h2><p>本站只展示用于网页的 WebP 展示图，不提供原图下载。照片原始文件由我单独保存。</p>',
    footerNote: '',
});

export async function listSettings(env) {
    const output = { ...DEFAULT_SETTINGS };
    try {
        const result = await env.DB.prepare('SELECT key, value FROM settings').all();
        for (const row of result.results || []) {
            output[row.key] = row.value;
        }
    } catch {
        // D1 may not be initialized yet; keep defaults.
    }
    return output;
}

export function seriesToJson(row) {
    return {
        key: row.key,
        title: row.title || row.key,
        subtitle: row.subtitle || '',
        description: row.description || '',
        coverSlug: row.cover_slug || '',
        published: row.published || '',
        weight: Number(row.weight) || 0,
        url: `/series/${row.key}/`,
    };
}

export async function listSeries(env) {
    const result = await env.DB.prepare('SELECT * FROM series ORDER BY weight ASC, published DESC, created_at DESC').all();
    return (result.results || []).map(seriesToJson);
}

export async function getSeriesRow(env, key) {
    return env.DB.prepare('SELECT * FROM series WHERE key = ?').bind(key).first();
}

export function validateSeriesInput(input, mode) {
    const source = input && typeof input === 'object' ? input : {};
    const errors = [];
    const values = {};
    if (mode === 'create') {
        const key = String(source.key ?? '').trim();
        if (!KEY_RE.test(key)) errors.push('专题 key 需为小写字母、数字、连字符');
        values.key = key;
    }
    for (const [field, max] of [['title', 80], ['subtitle', 160], ['description', 4000]]) {
        const raw = source[field];
        if (mode === 'update' && raw === undefined) { values[field] = ''; continue; }
        const text = String(raw ?? '').trim().slice(0, max);
        if (field === 'title' && !text) errors.push('专题名称不能为空');
        values[field] = text;
    }
    values.coverSlug = String(source.coverSlug ?? '').trim().slice(0, 64);
    if (values.coverSlug && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(values.coverSlug)) {
        errors.push('封面照片 key 格式不正确');
    }
    values.published = typeof source.published === 'string' && !Number.isNaN(Date.parse(source.published))
        ? source.published
        : new Date().toISOString();
    const weight = Number(source.weight);
    if (!Number.isInteger(weight) || weight < 0 || weight > 999) errors.push('排序值需为 0–999 的整数');
    values.weight = Number.isInteger(weight) ? weight : 0;
    return { values, errors };
}

export async function countPhotosBySeries(env, key) {
    const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM photos WHERE series_key = ?').bind(key).first();
    return Number(row?.n || 0);
}

export async function publicMeta(env) {
    let categories = fallbackCategories();
    try {
        categories = await listCategories(env);
    } catch {
        // keep static fallback
    }
    let settings = { ...DEFAULT_SETTINGS };
    try {
        settings = await listSettings(env);
    } catch {
        // keep defaults
    }
    let series = [];
    try {
        series = await listSeries(env);
    } catch {
        // keep empty
    }
    return { categories, settings, locations: meta.locations, series };
}
