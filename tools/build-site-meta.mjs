/**
 * 从 content/categories 和 data/locations.toml 生成 Functions 用的站点元数据。
 *
 * 输出：functions/_lib/site-meta.json
 * 分类标题/权重或地点列表变化后运行：npm run meta
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const categoriesDir = path.join(root, 'content', 'categories');
const entries = await readdir(categoriesDir, { withFileTypes: true });
const categories = [];
for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const source = await readFile(path.join(categoriesDir, entry.name, '_index.md'), 'utf8');
    const title = /^title\s*=\s*"([^"]*)"/m.exec(source)?.[1] ?? entry.name;
    const weight = Number(/^weight\s*=\s*(\d+)/m.exec(source)?.[1] ?? 0);
    categories.push({ key: entry.name, title, url: `/categories/${entry.name}/`, weight });
}
categories.sort((a, b) => a.weight - b.weight || a.key.localeCompare(b.key));

const locationsToml = await readFile(path.join(root, 'data', 'locations.toml'), 'utf8');
const locations = [];
for (const block of locationsToml.match(/\[\[location\]\][\s\S]*?(?=\[\[location\]\]|$)/g) ?? []) {
    const name = /^name\s*=\s*"([^"]*)"/m.exec(block)?.[1];
    const slug = /^slug\s*=\s*"([^"]*)"/m.exec(block)?.[1];
    if (name && slug) locations.push({ name, slug });
}

const meta = { categories, locations };
const outDir = path.join(root, 'functions', '_lib');
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, 'site-meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
console.log(`site-meta.json: ${categories.length} 个分类, ${locations.length} 个地点`);
