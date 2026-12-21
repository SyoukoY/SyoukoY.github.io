-- 首次初始化：4 个作品分类 + 站点文字默认值 + 旧分类迁移。
-- 全部使用 INSERT OR IGNORE / 条件 UPDATE，重复执行不会覆盖你已有修改。

INSERT OR IGNORE INTO categories (key, title, en_name, description, weight, created_at, updated_at) VALUES
('luminous', '流光', 'Luminous / Light & Shadow',
 '烟花、城市夜景、车轨、霓虹灯、日出日落。这些照片的核心魅力在于“光”：烟花是瞬间的光，城市夜景是人造的光，日出日落是自然的光。将它们放在一起，会形成一种极具张力的视觉序列。',
 1, 1797849000000, 1797849000000),
('wild', '旷野', 'Wild / Nature',
 '自然风光（山川、湖泊、森林）、极简风景。这里存放那些开阔、宁静、展现大自然原始力量的作品，与“流光”的喧嚣形成对比。',
 2, 1797849000000, 1797849000000),
('human', '人间', 'Human / Life',
 '写真、街头人文、带有故事感的瞬间。无论是专门拍摄的写真，还是抓拍的路人，核心都是“人”与“情感”。这个分类能让网站更有温度。',
 3, 1797849000000, 1797849000000),
('structure', '构筑', 'Structure / Urban',
 '城市风光（日景）、建筑局部、几何线条、街道。强调建筑的线条与几何美感，而不是夜景的光影。',
 4, 1797849000000, 1797849000000);

INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES
('siteTitle', '月球上见面', 1797849000000),
('heroKicker', 'DARKROOM ARCHIVE · 月球上见面', 1797849000000),
('heroTitle', '月球上见面', 1797849000000),
('heroSubtitle', '我希望我的照片能够治愈你', 1797849000000),
('bio', '我希望我的照片能够治愈你', 1797849000000),
('description', '月球上见面的摄影作品集', 1797849000000),
('aboutTitle', '月球上见面', 1797849000000),
('aboutContent', '<h2>关于我</h2><p>这里是「月球上见面」的摄影作品集。</p><p>关于我和摄影的故事还在整理中，之后会补上。</p><h2>关于本站</h2><p>本站只展示用于网页的 WebP 展示图，不提供原图下载。照片原始文件由我单独保存。</p>', 1797849000000),
('footerNote', '', 1797849000000);

-- 把旧分类下的照片迁移到新分类（只匹配旧 key，不会动新分类的照片）
UPDATE photos SET category = 'wild' WHERE category IN ('scenery', 'water', 'birds', 'animal');
UPDATE photos SET category = 'human' WHERE category IN ('humanist', 'exhibits');
