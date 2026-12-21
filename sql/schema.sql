-- 摄影网站数据字典（展示图存放在 Workers KV，原始照片不上传）。
CREATE TABLE IF NOT EXISTS photos (
    slug TEXT PRIMARY KEY,
    alt TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'wild',
    time TEXT NOT NULL,
    place TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    lat TEXT NOT NULL DEFAULT '',
    lng TEXT NOT NULL DEFAULT '',
    camera TEXT NOT NULL DEFAULT '',
    lens TEXT NOT NULL DEFAULT '',
    focus TEXT NOT NULL DEFAULT '',
    iso TEXT NOT NULL DEFAULT '',
    aperture TEXT NOT NULL DEFAULT '',
    shutter TEXT NOT NULL DEFAULT '',
    width INTEGER NOT NULL DEFAULT 1920,
    height INTEGER NOT NULL DEFAULT 1280,
    hash TEXT NOT NULL,
    source_hash TEXT NOT NULL DEFAULT '',
    published TEXT NOT NULL DEFAULT '',
    featured INTEGER NOT NULL DEFAULT 0,
    series_key TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_photos_time ON photos (time DESC);
CREATE INDEX IF NOT EXISTS idx_photos_category ON photos (category);

-- 作品分类（可在后台增删改，取代原先写死在 Hugo 内容目录里的分类）
CREATE TABLE IF NOT EXISTS categories (
    key TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    en_name TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    weight INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

-- 站点文字设置（首屏文案、关于页、简介等，可在后台可视化编辑）
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
);

-- 访问统计：按天记录页面浏览（轻量，无需第三方）
CREATE TABLE IF NOT EXISTS visits (
    day TEXT NOT NULL,
    path TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, path)
);
CREATE INDEX IF NOT EXISTS idx_visits_day ON visits (day DESC);

-- 组照专题：一组照片讲一个故事，照片通过 series_key 归属专题。
CREATE TABLE IF NOT EXISTS series (
    key TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    subtitle TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    cover_slug TEXT NOT NULL DEFAULT '',
    published TEXT NOT NULL DEFAULT '',
    weight INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
