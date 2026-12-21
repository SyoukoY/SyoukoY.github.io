import { corsHeaders, corsPreflight } from '../_lib/http.js';

export async function onRequest(context) {
    if (context.request.method === 'OPTIONS') return corsPreflight(context.request);
    const response = await context.next();
    const headers = new Headers(response.headers);
    const cors = corsHeaders(context.request);
    for (const [key, value] of Object.entries(cors)) {
        if (!headers.has(key)) headers.set(key, value);
    }
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
}
