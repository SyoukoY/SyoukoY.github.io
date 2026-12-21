-- 为已有数据库补充系列字段（CREATE TABLE IF NOT EXISTS 不会改已有表）。
-- 重复执行安全：先检测列是否存在。
ALTER TABLE photos ADD COLUMN series_key TEXT NOT NULL DEFAULT '';
