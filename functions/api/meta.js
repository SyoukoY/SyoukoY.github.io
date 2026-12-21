import { json } from '../_lib/http.js';
import { publicMeta } from '../_lib/photos.js';

export async function onRequestGet({ request, env }) {
    return json(await publicMeta(env), {}, request);
}
