import { json } from '../../_lib/http.js';
import { createSession, safeEqual, sessionCookie } from '../../_lib/auth.js';

export async function onRequestPost({ request, env }) {
    if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
        return json({ error: 'not_configured', message: '还未配置管理员密码或会话密钥' }, { status: 503 }, request);
    }
    let body;
    try {
        body = await request.json();
    } catch {
        return json({ error: 'bad_request', message: '请求格式不正确' }, { status: 400 }, request);
    }
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password || !(await safeEqual(password, env.ADMIN_PASSWORD))) {
        // Slow down online guessing a little.
        await new Promise((resolve) => setTimeout(resolve, 600));
        return json({ error: 'invalid_password', message: '密码不正确' }, { status: 401 }, request);
    }
    const token = await createSession(env);
    return json({ ok: true, expiresInDays: 7 }, {
        headers: { 'Set-Cookie': sessionCookie(request, token, 7 * 24 * 60 * 60) },
    }, request);
}
