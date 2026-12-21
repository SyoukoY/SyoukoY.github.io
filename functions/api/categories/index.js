import { json } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/auth.js';
import {
    getCategoryRow, listCategories, validateCategoryInput, categoryToJson,
} from '../../_lib/photos.js';

export async function onRequestGet({ request, env }) {
    return json({ categories: await listCategories(env) }, {}, request);
}

export async function onRequestPost({ request, env }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    let input;
    try { input = await request.json(); } catch {
        return json({ error: 'bad_request', message: '请求格式不正确' }, { status: 400 }, request);
    }
    const { values, errors } = validateCategoryInput(input, 'create');
    if (errors.length) return json({ error: 'validation', errors }, { status: 422 }, request);
    if (await getCategoryRow(env, values.key)) {
        return json({ error: 'duplicate', message: '这个 key 已存在' }, { status: 409 }, request);
    }
    const now = Date.now();
    await env.DB.prepare(
        'INSERT INTO categories (key, title, en_name, description, weight, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(values.key, values.title, values.enName, values.description, values.weight, now, now).run();
    const row = await getCategoryRow(env, values.key);
    return json({ category: categoryToJson(row) }, { status: 201 }, request);
}
