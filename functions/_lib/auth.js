import { json } from './http.js';

const COOKIE_NAME = 'photo_admin';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

function base64Url(bytes) {
    let binary = '';
    const view = new Uint8Array(bytes);
    for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeBase64Url(value) {
    return base64Url(new TextEncoder().encode(value));
}

function decodeBase64Url(value) {
    let input = value.replace(/-/g, '+').replace(/_/g, '/');
    while (input.length % 4) input += '=';
    const binary = atob(input);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
}

async function hmac(secret, message) {
    const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
    );
    const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
    return base64Url(signature);
}

/** Constant-time comparison of two secrets (compares SHA-256 digests). */
export async function safeEqual(left, right) {
    const encoder = new TextEncoder();
    const [a, b] = await Promise.all([
        crypto.subtle.digest('SHA-256', encoder.encode(String(left))),
        crypto.subtle.digest('SHA-256', encoder.encode(String(right))),
    ]);
    const viewA = new Uint8Array(a);
    const viewB = new Uint8Array(b);
    let diff = 0;
    for (let i = 0; i < viewA.length; i += 1) diff |= viewA[i] ^ viewB[i];
    return diff === 0;
}

export async function createSession(env, ttl = SESSION_TTL_SECONDS) {
    if (!env.SESSION_SECRET) throw new Error('SESSION_SECRET is not configured');
    const payload = encodeBase64Url(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + ttl }));
    return `${payload}.${await hmac(env.SESSION_SECRET, payload)}`;
}

export async function readSession(request, env) {
    if (!env.SESSION_SECRET) return null;
    const cookie = request.headers.get('Cookie') || '';
    const match = new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`).exec(cookie);
    if (!match) return null;
    const raw = match[1];
    const dot = raw.lastIndexOf('.');
    if (dot <= 0) return null;
    const payload = raw.slice(0, dot);
    const signature = raw.slice(dot + 1);
    const expected = await hmac(env.SESSION_SECRET, payload);
    if (signature.length !== expected.length) return null;
    let diff = 0;
    for (let i = 0; i < signature.length; i += 1) {
        diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    if (diff !== 0) return null;
    try {
        const data = JSON.parse(decodeBase64Url(payload));
        if (typeof data.exp !== 'number' || data.exp < Math.floor(Date.now() / 1000)) return null;
        return data;
    } catch {
        return null;
    }
}

export async function isAuthenticated(request, env) {
    return (await readSession(request, env)) !== null;
}

export function sessionCookie(request, value, maxAgeSeconds) {
    const secure = new URL(request.url).protocol === 'https:' ? ' Secure;' : '';
    return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds};${secure}`;
}

export function clearSessionCookie(request) {
    return sessionCookie(request, '', 0);
}

export async function requireAuth(request, env) {
    if (await isAuthenticated(request, env)) return null;
    return json({ error: 'unauthorized', message: '请先登录' }, { status: 401 }, request);
}
