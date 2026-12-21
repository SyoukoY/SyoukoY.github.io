import { json } from '../../_lib/http.js';
import { clearSessionCookie } from '../../_lib/auth.js';

export function onRequestPost({ request }) {
    return json({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookie(request) } }, request);
}
