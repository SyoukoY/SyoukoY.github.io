import { json } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/auth.js';
import { DEFAULT_SETTINGS, listSettings } from '../../_lib/photos.js';

const MAX_VALUE = 20000;

export async function onRequestGet({ request, env }) {
    return json({ settings: await listSettings(env) }, {}, request);
}

export async function onRequestPut({ request, env }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    let input;
    try { input = await request.json(); } catch {
        return json({ error: 'bad_request', message: '请求格式不正确' }, { status: 400 }, request);
    }
    const values = input && typeof input === 'object' ? input : {};
    const errors = [];
    const entries = [];
    for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS)) {
        if (values[key] === undefined) continue;
        const text = String(values[key] ?? '').slice(0, MAX_VALUE);
        if (key === 'aboutContent') {
            if (/<script[\s>]/i.test(text)) errors.push('关于页内容不能包含 script 标签');
        }
        if (['siteTitle', 'heroTitle', 'aboutTitle'].includes(key) && !text.trim()) {
            errors.push(`${key} 不能为空`);
        }
        entries.push([key, text]);
    }
    if (errors.length) return json({ error: 'validation', errors }, { status: 422 }, request);
    const now = Date.now();
    for (const [key, value] of entries) {
        await env.DB.prepare(
            'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) '
            + 'ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
        ).bind(key, value, now).run();
    }
    return json({ settings: await listSettings(env) }, {}, request);
}
