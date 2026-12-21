import { json } from '../../_lib/http.js';
import { requireAuth } from '../../_lib/auth.js';
import {
    getCategoryRow, validateCategoryInput, categoryToJson,
} from '../../_lib/photos.js';

export async function onRequestPut({ request, env, params }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    const existing = await getCategoryRow(env, params.key);
    if (!existing) return json({ error: 'not_found', message: '分类不存在' }, { status: 404 }, request);
    let input;
    try { input = await request.json(); } catch {
        return json({ error: 'bad_request', message: '请求格式不正确' }, { status: 400 }, request);
    }
    const { values, errors } = validateCategoryInput(input, 'update');
    if (errors.length) return json({ error: 'validation', errors }, { status: 422 }, request);
    await env.DB.prepare(
        'UPDATE categories SET title = ?, en_name = ?, description = ?, weight = ?, updated_at = ? WHERE key = ?',
    ).bind(values.title, values.enName, values.description, values.weight, Date.now(), params.key).run();
    return json({ category: categoryToJson(await getCategoryRow(env, params.key)) }, {}, request);
}

export async function onRequestDelete({ request, env, params }) {
    const unauthorized = await requireAuth(request, env);
    if (unauthorized) return unauthorized;
    if (!env.DB) return json({ error: 'not_configured' }, { status: 503 }, request);
    const existing = await getCategoryRow(env, params.key);
    if (!existing) return json({ error: 'not_found', message: '分类不存在' }, { status: 404 }, request);
    const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM photos WHERE category = ?').bind(params.key).first();
    if (Number(used?.n || 0) > 0) {
        return json({
            error: 'in_use',
            message: `该分类下还有 ${used.n} 张照片，请先把这些照片改到其它分类再删除。`,
        }, { status: 409 }, request);
    }
    await env.DB.prepare('DELETE FROM categories WHERE key = ?').bind(params.key).run();
    return json({ ok: true }, {}, request);
}
