import { json } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/auth.js';
import {
    MAX_VARIANT_BYTES, WIDTHS, getPhotoRow, listPhotoRows, listCategories, listSeries, listSettings,
    normalizeMeta, photoObjectKeys, photoToJson, publicMeta, uniqueSlug,
} from '../../_lib/photos.js';

const MAX_BODY_BYTES = 80 * 1024 * 1024;

export async function onRequestGet({ request, env }) {
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    const rows = await listPhotoRows(env);
    const categories = await listCategories(env);
    const settings = await listSettings(env);
    const series = await listSeries(env);
    const origin = new URL(request.url).origin;
    return json({
        photos: rows.map((row) => photoToJson(row, origin, categories)),
        categories,
        settings,
        series,
        locations: (await publicMeta(env)).locations,
    }, {}, request);
}

export async function onRequestPost({ request, env }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB || !env.PHOTOS) return json({ error: 'not_configured', message: '存储未配置' }, { status: 503 }, request);
    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
        return json({ error: 'too_large', message: '上传内容过大' }, { status: 413 }, request);
    }

    let form;
    try {
        form = await request.formData();
    } catch {
        return json({ error: 'bad_multipart', message: '上传格式不正确' }, { status: 400 }, request);
    }
    let input;
    try {
        input = JSON.parse(String(form.get('meta') || '{}'));
    } catch {
        return json({ error: 'bad_meta', message: '照片信息格式不正确' }, { status: 400 }, request);
    }

    const categories = await listCategories(env);
    const { values, errors } = normalizeMeta(input, 'create', categories);
    const files = {};
    for (const width of WIDTHS) {
        const file = form.get(`w_${width}`);
        if (!file || typeof file === 'string') {
            errors.push(`缺少 ${width}px 展示图`);
            continue;
        }
        if (file.size === 0 || file.size > MAX_VARIANT_BYTES) {
            errors.push(`${width}px 展示图大小异常`);
            continue;
        }
        if (file.type && file.type !== 'image/webp') {
            errors.push(`${width}px 展示图必须是 WebP`);
            continue;
        }
        files[width] = file;
    }
    if (errors.length) return json({ error: 'validation', errors }, { status: 422 }, request);

    const requested = typeof input?.slug === 'string' ? input.slug.trim() : '';
    const base = /^[a-z0-9][a-z0-9-]{0,63}$/.test(requested)
        ? requested
        : (input?.filename ? String(input.filename).replace(/\.[^.]+$/, '') : '');
    let slug;
    try {
        slug = await uniqueSlug(env, base);
    } catch (error) {
        return json({ error: 'slug_failed', message: String(error?.message || error) }, { status: 500 }, request);
    }

    const now = Date.now();
    const keys = photoObjectKeys(slug);
    try {
        for (const [index, width] of WIDTHS.entries()) {
            const bytes = await files[width].arrayBuffer();
            await env.PHOTOS.put(keys[index], bytes, {
                metadata: { contentType: 'image/webp' },
            });
        }
        await env.DB.prepare(
            'INSERT INTO photos (slug, alt, category, time, place, address, location, lat, lng, camera, lens, focus, iso, aperture, shutter, width, height, hash, source_hash, published, featured, series_key, created_at, updated_at) '
            + 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(
            slug, values.alt, values.category, values.time, values.place, values.address,
            values.location, values.lat, values.lng, values.camera, values.lens, values.focus,
            values.iso, values.aperture, values.shutter, values.width, values.height, values.hash,
            values.sourceHash, values.published, values.featured ? 1 : 0, values.seriesKey, now, now,
        ).run();
    } catch (error) {
        await Promise.allSettled(keys.map((key) => env.PHOTOS.delete(key)));
        return json({ error: 'storage_failed', message: '保存失败，请稍后重试' }, { status: 500 }, request);
    }

    const row = await getPhotoRow(env, slug);
    return json({ photo: photoToJson(row, new URL(request.url).origin, await listCategories(env)) }, { status: 201 }, request);
}
