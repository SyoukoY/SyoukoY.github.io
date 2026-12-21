/**
 * 生成公开展示图（不公开原图）。
 *
 * 输入：source-images/ 下的图片（建议 1920px 以上、文件名用 ASCII，例如 DSC_0001.jpg）
 * 输出：static/images/photos/w_<width>/<name>.webp
 *
 * 用法：npm install && node tools/build-display-images.mjs
 * 原图只留在本地，请不要把 source-images/ 提交到公开仓库。
 */
import sharp from 'sharp';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'source-images');
const outDir = path.join(root, 'static', 'images', 'photos');

// 这些宽度分别供首屏、灯箱、作品网格、分类封面、高分屏全屏浏览使用。
const widths = [640, 800, 960, 1000, 1200, 1280, 1920, 2560, 3840];

// 大图用更高的质量档位，小图保持较小体积。
const qualityFor = (width) => (width <= 1280 ? 82 : width <= 1920 ? 88 : 90);
const sourceExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.avif']);

const entries = (await readdir(sourceDir, { withFileTypes: true }))
  .filter((e) => e.isFile() && sourceExts.has(path.extname(e.name).toLowerCase()))
  .map((e) => e.name)
  .sort();

if (!entries.length) {
  console.error('source-images/ 里没有图片。');
  process.exit(1);
}

for (const name of entries) {
  if (!/^[\x20-\x7E]+$/.test(name)) {
    console.warn(`文件名包含非 ASCII 字符，URL 可能不一致：${name}`);
  }
}

const jobs = [];
for (const name of entries) {
  const stem = path.basename(name, path.extname(name));
  const input = path.join(sourceDir, name);

  for (const width of widths) {
    jobs.push(async () => {
      const dir = path.join(outDir, `w_${width}`);
      await mkdir(dir, { recursive: true });
      await sharp(input, { failOn: 'none' })
        .rotate()
        .resize({ width, withoutEnlargement: false })
        .webp({ quality: qualityFor(width), effort: 4 })
        .toFile(path.join(dir, `${stem}.webp`));
    });
  }
}

let next = 0;
let done = 0;
const worker = async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    await job();
    done++;
    if (done % 20 === 0 || done === jobs.length) {
      console.log(`已处理 ${done}/${jobs.length} 个展示图任务`);
    }
  }
};

await Promise.all(Array.from({ length: 3 }, worker));
console.log(`完成：${entries.length} 张源图 → ${path.relative(root, outDir)}`);
