const KEY_PATTERN = /^photos\/w_(640|800|960|1000|1200|1280|1920|2560|3840)\/[a-z0-9][a-z0-9-]{0,63}\.webp$/;

export async function onRequest({ request, env, params, waitUntil }) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (!env.PHOTOS) return new Response('Not configured', { status: 503 });
    const rawPath = Array.isArray(params.path) ? params.path.join('/') : String(params.path || '');
    const key = rawPath.replace(/^\/+/, '');
    if (!KEY_PATTERN.test(key)) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

    // Immutable URLs (?v=<hash>) are safe to cache at the edge to keep KV reads low.
    let cache = null;
    try { cache = caches.default; } catch { cache = null; }
    if (cache && request.method === 'GET') {
        try {
            const cached = await cache.match(request);
            if (cached) return cached;
        } catch { /* Cache API is best-effort. */ }
    }

    const value = await env.PHOTOS.get(key, { type: 'arrayBuffer' });
    const etag = `"${(new URL(request.url).searchParams.get('v') || key).replace(/[^A-Za-z0-9_-]/g, '')}"`;
    const headers = new Headers({
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'ETag': etag,
        'X-Content-Type-Options': 'nosniff',
    });

    let body = value;
    if (value === null || value === undefined) {
        // 回退：KV 里没有时，尝试从站点静态目录读取（兼容已随站点一起构建的展示图）。
        if (env.ASSETS) {
            try {
                const fallbackUrl = new URL('/images/' + key, request.url);
                const asset = await env.ASSETS.fetch(new Request(fallbackUrl.toString(), { method: 'GET' }));
                if (asset && asset.ok) body = await asset.arrayBuffer();
            } catch { /* fall through to 404 */ }
        }
        if (body === null || body === undefined) {
            return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
        }
    }
    if (request.headers.get('If-None-Match') === etag) {
        return new Response(null, { status: 304, headers });
    }
    const response = new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
    if (cache && request.method === 'GET' && waitUntil) {
        try { waitUntil(cache.put(request, response.clone())); } catch { /* ignore cache write failure */ }
    }
    return response;
}
