const ALLOWED_ORIGINS = new Set([
    'https://yueqiu-photo.pages.dev',
    'https://syoukoy.github.io',
]);

/** Mirror pages on GitHub Pages may read the primary site's public API. */
function allowedOrigin(request) {
    const origin = request.headers.get('Origin') || '';
    if (!origin) return null;
    if (ALLOWED_ORIGINS.has(origin)) return origin;
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
    return null;
}

export function corsHeaders(request) {
    const origin = allowedOrigin(request);
    const headers = { Vary: 'Origin' };
    if (origin) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
        headers['Access-Control-Allow-Headers'] = 'Content-Type';
        headers['Access-Control-Max-Age'] = '600';
    }
    return headers;
}

export function json(data, { status = 200, headers = {} } = {}, request) {
    const responseHeaders = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...headers,
    };
    if (request) Object.assign(responseHeaders, corsHeaders(request));
    return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}

export function corsPreflight(request) {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
}
