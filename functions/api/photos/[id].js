import { json } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/auth.js';
import {
    getPhotoRow, listCategories, normalizeMeta, photoObjectKeys, photoToJson,
} from '../../_lib/photos.js';

export async function onRequestGet({ request, env, params }) {
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    const row = await getPhotoRow(env, params.id);
    if (!row) return json({ error: 'not_found' }, { status: 404 }, request);
    return json({ photo: photoToJson(row, new URL(request.url).origin, await listCategories(env)) }, {}, request);
}

export async function onRequestPut({ request, env, params }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    const existing = await getPhotoRow(env, params.id);
    if (!existing) return json({ error: 'not_found', message: '照片不存在' }, { status: 404 }, request);
    let input;
    try {
        input = await request.json();
    } catch {
        return json({ error: 'bad_request', message: '请求格式不正确' }, { status: 400 }, request);
    }
    const categories = await listCategories(env);
    const { values, errors } = normalizeMeta(input, 'update', categories);
    if (errors.length) return json({ error: 'validation', errors }, { status: 422 }, request);

    await env.DB.prepare(
        'UPDATE photos SET alt = ?, category = ?, time = ?, place = ?, address = ?, location = ?, lat = ?, lng = ?, '
        + 'camera = ?, lens = ?, focus = ?, iso = ?, aperture = ?, shutter = ?, featured = ?, series_key = ?, '
        + 'updated_at = ? WHERE slug = ?',
    ).bind(
        values.alt, values.category, values.time, values.place, values.address, values.location,
        values.lat, values.lng, values.camera, values.lens, values.focus, values.iso, values.aperture,
        values.shutter, values.featured ? 1 : 0, values.seriesKey, Date.now(), params.id,
    ).run();

    const row = await getPhotoRow(env, params.id);
    return json({ photo: photoToJson(row, new URL(request.url).origin, categories) }, {}, request);
}

export async function onRequestDelete({ request, env, params }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB || !env.PHOTOS) return json({ error: 'not_configured' }, { status: 503 }, request);
    const existing = await getPhotoRow(env, params.id);
    if (!existing) return json({ error: 'not_found', message: '照片不存在' }, { status: 404 }, request);
    await Promise.allSettled(photoObjectKeys(params.id).map((key) => env.PHOTOS.delete(key)));
    await env.DB.prepare('DELETE FROM photos WHERE slug = ?').bind(params.id).run();
    return json({ ok: true }, {}, request);
}
