/**
 * 把 data/photos/*.toml 里登记的照片（以及 static/images/photos 下已生成的展示图）
 * 通过网站后台 API 上传到站点，用于首次迁移或导入现有照片。
 *
 * 用法：
 *   BASE_URL=https://yueqiu-photo.pages.dev ADMIN_PASSWORD=你的密码 node tools/seed-remote.mjs
 * 本地预览：
 *   BASE_URL=http://127.0.0.1:8788 ADMIN_PASSWORD=test-admin-pass node tools/seed-remote.mjs
 *
 * 已存在的 slug 会被跳过；不会删除或覆盖现有照片。
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.env.BASE_URL || 'https://yueqiu-photo.pages.dev').replace(/\/+$/, '');
const password = process.env.ADMIN_PASSWORD || '';
const WIDTHS = [640, 800, 960, 1000, 1200, 1280, 1920];

if (!password) {
    console.error('请先设置 ADMIN_PASSWORD 环境变量。');
    process.exit(1);
}

const rows = [];
const photosDir = path.join(root, 'data', 'photos');
for (const file of (await readdir(photosDir)).filter((name) => name.endsWith('.toml')).sort()) {
    const source = await readFile(path.join(photosDir, file), 'utf8');
    for (const block of source.split(/^\[\[photo\]\]\s*$/m).slice(1)) {
        const values = {};
        for (const match of block.matchAll(/^([a-zA-Z_]+)\s*=\s*(.+)$/gm)) {
            const raw = match[2].trim();
            values[match[1]] = raw.startsWith('"')
                ? JSON.parse(raw.replace(/,\s*$/, ''))
                : raw === 'true' ? true : raw === 'false' ? false : raw;
        }
        const slug = path.basename(String(values.src || ''), path.extname(String(values.src || '')));
        if (slug) rows.push({ ...values, slug });
    }
}
if (!rows.length) {
    console.error('data/photos 里没有照片登记。');
    process.exit(1);
}

const login = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
});
if (!login.ok) {
    console.error('登录失败:', login.status, await login.text());
    process.exit(1);
}
const setCookies = typeof login.headers.getSetCookie === 'function'
    ? login.headers.getSetCookie()
    : [login.headers.get('set-cookie')].filter(Boolean);
const cookie = setCookies.map((value) => value.split(';')[0]).join('; ');

const existingResponse = await fetch(base + '/api/photos');
const existing = new Set(existingResponse.ok ? (await existingResponse.json()).photos.map((photo) => photo.slug) : []);
let added = 0;
let skipped = 0;
let failed = 0;

for (const row of rows) {
    if (existing.has(row.slug)) {
        console.log('跳过已存在:', row.slug);
        skipped += 1;
        continue;
    }
    const form = new FormData();
    form.append('meta', JSON.stringify({
        alt: row.alt,
        category: row.category,
        time: row.time,
        place: row.place || '',
        address: row.address || '',
        location: row.location || '',
        lat: row.lat || '',
        lng: row.lng || '',
        camera: row.camera || '',
        lens: row.lens || '',
        focus: row.focus || '',
        iso: row.iso || '',
        aperture: row.aperture || '',
        shutter: row.shutter || '',
        width: Number(row.width) || 1920,
        height: Number(row.height) || 1280,
        hash: row.hash,
        sourceHash: row.source_hash || '',
        published: row.published || '',
        featured: row.featured === true,
        filename: row.slug + '.jpg',
        slug: row.slug,
    }));
    let missing = false;
    for (const width of WIDTHS) {
        const file = path.join(root, 'static', 'images', 'photos', `w_${width}`, `${row.slug}.webp`);
        try {
            await stat(file);
        } catch {
            missing = true;
            break;
        }
        form.append(`w_${width}`, new Blob([await readFile(file)], { type: 'image/webp' }), `w_${width}.webp`);
    }
    if (missing) {
        console.error('缺少展示图:', row.slug, '（先运行 npm run images）');
        failed += 1;
        continue;
    }
    const response = await fetch(base + '/api/photos', { method: 'POST', headers: { Cookie: cookie }, body: form });
    if (!response.ok) {
        console.error('上传失败:', row.slug, response.status, await response.text());
        failed += 1;
        continue;
    }
    added += 1;
    console.log('已上传:', row.slug);
}
console.log(`完成: 新增 ${added} 张，跳过 ${skipped} 张，失败 ${failed} 张`);
process.exit(failed ? 1 : 0);
