# 月球上见面 · 摄影作品集

一个只展示、不提供原图下载的个人摄影网站。当前版本按
[photo.z41sarrebol.cn](https://photo.z41sarrebol.cn/) 的深色画册风格制作：
全屏首屏轮播、黑色底、宋体大标题、四列作品网格、分类手风琴和独立灯箱。

> 现状：8 张作品图片都还是本地生成的占位图（图内带 `SAMPLE` 标记，标题里带“示例”）。
> 正式使用前需要替换成你的真实照片。新站现在以
> [yueqiu-photo.pages.dev](https://yueqiu-photo.pages.dev/)（Cloudflare Pages）为主站，
> [syoukoy.github.io](https://syoukoy.github.io/)（GitHub Pages）作为备用镜像。
> 旧站内容保留在 `legacy-site-main` 和 `legacy-site-master` 分支。

## 页面

- `/` 首页：全屏轮播 + 可点击聚焦的分类封面浏览区
- `/gallery/` 全部作品：范围、年份、地点、类型四组筛选
- `/categories/` 作品分类：桌面端横向手风琴，手机端纵向折叠列表
- `/categories/<key>/` 单个分类：该分类的作品网格
- `/footprint/` 足迹：按拍摄地点聚合的地点入口
- `/about/` 关于

## 动效与交互

- **首页首屏**：双图层图片交叉淡入并缓慢推近，右侧标记线显示当前轮播进度；标题、说明和按钮分层入场。
  鼠标悬停、键盘聚焦或页面在后台时暂停轮播。
- **首页分类浏览**：参考 Project Aperture 的聚焦浏览方式。封面默认灰度显示，悬停时略微还原色彩；
  点击后当前封面放大居中并还原色彩，左右封面变暗，显示作品数量、关闭按钮和“浏览作品”；
  支持左右方向键切换、`Esc` 返回，点击当前封面进入该分类。
- **作品网格**：卡片进入视口时上浮，图片从灰度渐变为彩色；筛选后新露出的卡片会重新入场。
  每张作品下方常驻标题、拍摄地和日期。
- **灯箱**：模糊图片底色、左右切换、缩略图胶片条，以及右侧信息面板
  （地点、日期、机身、镜头、焦距、光圈、快门、感光度）。支持自动播放进度条、
  键盘方向键、`Esc` 关闭和手机滑动切换。
- **图片放大**：灯箱顶部放大按钮可把图片放大到 2×（再点还原），也可以用滚轮、
  双指捏合在 1×–4× 之间缩放，放大后拖动平移；放大时收起信息面板与缩略图条，
  避免切换图片。
- **图片全屏**：全屏按钮进入浏览器原生全屏，同时只保留主图、顶栏与左右箭头，
  隐藏信息面板和缩略图条；3 秒无操作后控件淡出，移动鼠标或触摸可唤回。
  浏览器不支持原生全屏时仍会降级为同样的图片沉浸布局。
- **图像分析**：灯箱信息面板下方新增“图像分析”折叠区，统计当前图片的影调直方图、
  曝光灰阶、动态范围、明度中位数、色卡、饱和度和色相分布。统计在浏览器本地完成，
  不访问任何外部服务，也不会请求原始照片；数值用于浏览参考，不是专业校色测量。
- **跨页与主题**：使用 View Transitions API 做页面交叉淡入和主题切换；不支持时自动回退到普通切换。
- **可访问性**：所有动效都尊重 `prefers-reduced-motion`；灯箱支持焦点循环与返回触发卡片。

## 加载速度

- 首页首屏只在当前大图加载完成后按需加载下一张轮播图，不再一进入页面就预取相邻图片；
  大屏预载 1920 宽，手机和平板由 `srcset` 自行选择合适宽度。
- 作品网格、分类封面、灯箱缩略图使用懒加载；首屏下方的分类封面使用低优先级。
- 展示图按 640 / 800 / 960 / 1000 / 1200 / 1280 / 1920 多档宽度生成 WebP，浏览器按屏幕和像素密度选择。
- 字体全部自托管并设置 `font-display: swap`，不依赖外部 CDN。
- 主站使用 Cloudflare Pages：图片、字体、CSS、JS 在 `static/_headers` 中设置为一年缓存，
  HTML 保持每次校验，返访时不需要重新下载大图。
- GitHub Pages 的静态资源缓存只有 10 分钟，且服务器在海外，中国大陆访问速度受跨境网络影响较大，
  因此仅作为备用镜像。如果访问者主要在中国大陆，后续仍可迁移到国内对象存储 + CDN
  （需要域名；使用国内 CDN 通常需要 ICP 备案）。Cloudflare 等海外 CDN 可以改善部分线路，
  但国内速度不保证。

## 本地预览

需要 Hugo `0.172.4`（普通版即可，不需要 extended）。

```bash
hugo server
```

或者先构建再查看 `public/`：

```bash
hugo --gc --minify --cleanDestinationDir
```

项目是纯静态站点，不依赖 Node 才能构建。Node 只用于重新生成展示图：

```bash
npm install
npm run images
```

## 放入真实照片

1. 把原图母版放到 `source-images/`。该目录已被 `.gitignore` 忽略，不会进入公开仓库。
2. 运行 `npm run images`，生成 `static/images/photos/w_<width>/<name>.webp`。
3. 在 `data/photos/2026.toml` 里按现有条目格式补充元数据：`src`、`alt`、`category`、
   `time`、`place`、`location`、`width`、`height`、`hash`、`featured` 等。
4. 把占位条目从 `data/photos/2026.toml` 删除。

模板不提供原始 JPG 的公开路径，也没有下载按钮；原图只留在本地。

## 主题与文件

- 主题：`themes/moonfolio/`（为本站新写的 Hugo 主题）
- 页面模板：`themes/moonfolio/layouts/`
- 样式/脚本：`themes/moonfolio/assets/`
- 字体：`static/fonts/noto-serif-sc/`、`static/fonts/cormorant-garamond/`
- 字体许可：`static/fonts/licenses/`
- 站点配置：`hugo.toml`
- 图标：`static/icons/`

整站运行时资源都在本地，不依赖外部字体或脚本 CDN。

## 发布到 Cloudflare Pages（主站）

线上地址：[yueqiu-photo.pages.dev](https://yueqiu-photo.pages.dev/)。

项目是 Cloudflare Pages 的 **Direct Upload** 项目，没有绑定 GitHub 自动构建；当前版本由本地构建后上传：

```bash
hugo --gc --minify --cleanDestinationDir --panicOnWarning
npx wrangler pages deploy public --project-name yueqiu-photo --branch main
```

如果本机没有 Wrangler，可以用 `npx wrangler` 临时执行，或者先运行
`npx wrangler login` 完成 Cloudflare 授权。根目录的 `static/_headers` 会随构建进入 `public/`，
给 Cloudflare Pages 提供图片、字体、CSS、JS 的长缓存规则；GitHub Pages 会忽略这些规则。

以后如果需要自动部署，可以把 GitHub 仓库接入 Cloudflare Pages，或者新增一个 GitHub Actions
工作流调用 Wrangler；目前还没有配置。

## 发布到 GitHub Pages（备用镜像）

GitHub Pages 地址：[syoukoy.github.io](https://syoukoy.github.io/)，仓库为 `SyoukoY/SyoukoY.github.io`。

站点通过 `.github/workflows/deploy.yml` 在每次推送到 `main` 时构建并发布；
**Settings → Pages → Build and deployment** 的 Source 已切换为 **GitHub Actions**。
由于 `hugo.toml` 的 `baseURL` 已指向 Cloudflare 主站，GitHub Pages 镜像的 canonical、RSS
和分享元信息会指向主站。

2026-12-20 的迁移保留了旧站备份：

- `legacy-site-main`：迁移前的 main 分支（旧站页面）
- `legacy-site-master`：迁移前的 master 分支

另有两份 tar 备份保存在本地工作区的 `backups/legacy-site/` 目录，未提交到仓库。

## 后续迁移

- 自定义域名：在 Cloudflare Pages 项目里绑定域名，再把 `hugo.toml` 的 `baseURL` 改为新域名并重新部署。
  走 Cloudflare Pages 本身不需要 ICP 备案。
- 迁移到自己的服务器：整个 `public/` 目录都是纯静态文件，可以直接复制到 Nginx。
- 如果以后本站的展示图片超过 GitHub Pages 的站点容量，再把图片目录迁到对象存储，
  只改图片 URL 前缀即可。

## 设计参考与许可

- 风格与版式参考：[PhotoFolio](https://github.com/guanqr/photo-folio)（MIT）。
  本站的 `themes/moonfolio` 是独立实现，没有直接复制原主题模板。
- 浏览与动效参考：[Project Aperture](https://www.project-aperture.com/)。
- 照片信息展示参考：[Guanqr 观鸟作品页](https://photo.guanqr.com/series/birdwatching/)。
- 字体：Noto Serif SC、Cormorant Garamond，均为 SIL Open Font License 1.1。
  完整授权文本见 `static/fonts/licenses/`。
- 其它说明见 `THIRD_PARTY_NOTICES.md`。
