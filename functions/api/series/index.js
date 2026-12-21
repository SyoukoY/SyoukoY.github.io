import { json } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/auth.js';
import {
    getSeriesRow, listSeries, validateSeriesInput, seriesToJson, countPhotosBySeries,
} from '../../_lib/photos.js';

export async function onRequestGet({ request, env }) {
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    const series = await listSeries(env);
    const withCounts = [];
    for (const item of series) {
        withCounts.push({ ...item, count: await countPhotosBySeries(env, item.key) });
    }
    return json({ series: withCounts }, {}, request);
}

export async function onRequestPost({ request, env }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    let input;
    try { input = await request.json(); } catch {
        return json({ error: 'bad_request', message: '请求格式不正确' }, { status: 400 }, request);
    }
    const { values, errors } = validateSeriesInput(input, 'create');
    if (errors.length) return json({ error: 'validation', errors }, { status: 422 }, request);
    if (await getSeriesRow(env, values.key)) {
        return json({ error: 'duplicate', message: '这个 key 已存在' }, { status: 409 }, request);
    }
    const now = Date.now();
    await env.DB.prepare(
        'INSERT INTO series (key, title, subtitle, description, cover_slug, published, weight, created_at, updated_at) '
        + 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(values.key, values.title, values.subtitle, values.description, values.coverSlug, values.published, values.weight, now, now).run();
    return json({ series: seriesToJson(await getSeriesRow(env, values.key)) }, { status: 201 }, request);
}
