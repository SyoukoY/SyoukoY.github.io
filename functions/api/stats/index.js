import { json } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/auth.js';

function dayKey(date) {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

/** 访客页面浏览上报：公开、轻量、不记录个人信息。 */
export async function onRequestPost({ request, env }) {
    if (!env.DB) return json({ ok: false }, { status: 503 }, request);
    let input;
    try { input = await request.json(); } catch { return json({ ok: false }, { status: 400 }, request); }
    const rawPath = String(input?.path ?? '');
    if (!rawPath.startsWith('/') || rawPath.length > 120 || rawPath.includes('?')) {
        return json({ ok: false }, { status: 400 }, request);
    }
    const path = rawPath === '' ? '/' : rawPath;
    const day = dayKey(new Date());
    await env.DB.prepare(
        'INSERT INTO visits (day, path, count) VALUES (?, ?, 1) '
        + 'ON CONFLICT(day, path) DO UPDATE SET count = count + 1',
    ).bind(day, path).run();
    return json({ ok: true }, {}, request);
}

/** 后台读取统计数据。 */
export async function onRequestGet({ request, env }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    const result = await env.DB.prepare('SELECT day, path, count FROM visits ORDER BY day DESC, count DESC').all();
    const rows = result.results || [];
    const days = [];
    const paths = [];
    let total = 0;
    for (const row of rows) {
        total += Number(row.count) || 0;
        if (!days.includes(row.day)) days.push(row.day);
        const entry = paths.find((item) => item.path === row.path);
        if (entry) entry.count += Number(row.count) || 0;
        else paths.push({ path: row.path, count: Number(row.count) || 0 });
    }
    paths.sort((a, b) => b.count - a.count);
    return json({
        total,
        days: days.length,
        byDay: rows.reduce((map, row) => {
            if (!map[row.day]) map[row.day] = 0;
            map[row.day] += Number(row.count) || 0;
            return map;
        }, {}),
        byPath: paths.slice(0, 20),
    }, {}, request);
}
