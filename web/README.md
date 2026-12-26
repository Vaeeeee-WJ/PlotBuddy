# PlotBuddy Web

将 PlotCubby（Python/Tkinter 桌面工具）重构为 **Django + Vue 3** 的全栈 Web 应用，用于生成论文插图中的「局部细节放大图」。

```
F:\PlotBuddy\
├── plotcubby.py          # 原桌面版（保留）
└── web\                  # ← 本项目
    ├── manage.py
    ├── backend\          # Django：设置 / URL / SPA 托管
    ├── presets\          # 可选的配置模板 CRUD（仅 JSON，不存图片）
    └── frontend\         # Vue 3 + Vite
        └── src\
            ├── lib\          # 纯函数：几何、布局、效果图模型、标注、导出、图片加载（有单元测试）
            ├── composables\  # 编辑器状态、撤销/重做
            ├── components\   # ImageStage（框选）、PreviewCanvas、ZoomInspector、ParamPanel、DropZone
            └── styles\       # tokens.css 设计变量 / base / components
```

## 两条硬约束

| 约束 | 实现方式 |
|---|---|
| **图片不上传** | 前端用 `URL.createObjectURL` 本地加载；Django 没有任何接收图片的接口；导出在浏览器内完成 |
| **不使用 Canvas API** | 原图用 `<img>`，选区用绝对定位 `<div>` 叠加层，标注用 `<svg><text>`；导出先生成自包含 SVG，再由浏览器原生 SVG → PNG（唯一的 `<canvas>` 调用只有 `drawImage` + `toBlob`，不含绘制逻辑） |

## 本地开发

```bash
# 后端（任选终端）
cd web
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver          # http://127.0.0.1:8000

# 前端热更新开发（另一个终端）
cd web/frontend
npm install
npm run dev                         # http://127.0.0.1:5173，/api 代理到 8000

# 生产：构建后由 Django 直接托管
npm run build                       # 输出到 frontend/dist，刷新 8000 即可
```

```bash
npm test                            # Vitest 单元测试（几何 / 图片校验 / 编辑器状态）
```

## 部署

`frontend/dist` 是纯静态站（图片处理全部在浏览器完成，页面不请求 `/api/`），任何静态托管都能直接使用：

- **GitHub Pages**：仓库根目录的 `.github/workflows/pages.yml` 在 `web` 分支有新提交时自动测试、构建并发布，
  地址 <https://vaeeeee-wj.github.io/PlotBuddy/>。项目站点挂在 `/PlotBuddy/` 子路径下，所以构建时加 `--base=./`
  用相对路径引用资源。首次需在仓库 Settings → Pages 中把 Source 设为「GitHub Actions」。
- **EdgeOne Makers**：`frontend/edgeone.json` 已配置好（`npm run build` → `dist`，所有路径回退到 `index.html`），
  在 `frontend/` 目录执行 `makers deploy` 即可。

Django 后端只负责本地托管与预设模板接口，不参与以上两种线上部署。

## 第一阶段已实现

- 图片拖拽 / 点击上传，PNG / JPG / WebP，仅本地处理，显示原始尺寸与文件大小
- DOM 框选：拖拽绘制矩形、半透明填充 + 边框、自动分配红 / 蓝 / 绿 / 橙、带序号标签
- 达到「放大区域个数」后停止接受新框选（与桌面版一致），状态栏给出提示
- 区域可拖拽移动、拖动 8 个手柄缩放；`Delete` 删除、方向键微调
- 参数面板：个数 1–4、线宽 1–10、排列方向、子图间距、每区域颜色、实时预览开关
- 撤销 / 重做（`Ctrl+Z` / `Ctrl+Shift+Z`），一次拖拽占一条记录
- 快捷键：`R` 清空、`1–4` 选择区域
- 浅色 / 暗色主题（记忆到 localStorage）
- 响应式：≤900px 时面板移到下方
- Django：预设模板 CRUD 接口 `GET/POST /api/presets/`、`GET/PUT/DELETE /api/presets/<id>/`

## 第二阶段（已实现）：实时预览

三栏布局：**左侧编辑**（可交互框选 + 局部放大）｜**中间实时效果**｜右侧参数。

- 子图用 `<div overflow:hidden>` 内嵌同一张 `<img>`，以 `translate` 把框选区域推到容器内 —— 纯 DOM/CSS
- **拼接规则**（`src/lib/layout.js`）：子图条与原图对齐 —— 排在下/上方时子图条总宽 = 原图宽，
  所有子图等高；排在左/右方时总高 = 原图高，所有子图等宽。首个子图与原图起始边对齐、末尾与结束边对齐，
  子图之间用「子图间距」隔开；间距越大，留给子图的空间越少，放大倍率就越低（**等比例放大**，
  倍率 = 子图宽 / (区域宽 × 原图宽)，不是拉伸模糊）
- 不画引导线
- **子图与原图间距**可调（默认 0），在参数面板「样式」区滑块控制
- 原图按可用宽度显示（不放大）；左右排列超出可用宽度时整体等比缩小
- **局部放大**（`ZoomInspector.vue`）：原图下方固定高度的区域，显示正在绘制 / 当前激活区域的放大图，
  默认放大到与原图同宽（过高时按高度上限 200px 适配）
- **批量处理**：在参数面板「批量处理」中一次添加多张图片，所有图片共用同一组归一化区域与样式；
  预览区可在「当前图」与「全部 N 张」之间切换，批量列表中点选一张即可在左侧查看和微调
- 随框选 / 移动 / 参数变化实时更新

## 第三阶段（已实现）：编号标注与导出

- **统一模型**（`src/lib/figure.js`）：`buildFigureModel()` 输出整张效果图的几何与样式 —— 原图位置、区域框、
  各子图的位置 / 尺寸 / 内部偏移、标注文字与位置。预览（DOM）与导出（SVG）都只从这个模型取值，
  因此排列方向、间距、线宽、倍率、颜色、标注在两边**天然一致**，不存在「导出前再校验一遍参数」的问题
- 间距、线宽等参数均以**原图像素**为单位（模型内部乘以 `unit`：预览 = 显示比例，导出 = 1 / 2 / 3），
  所以预览里看到的相对比例就是导出结果的比例
- **编号标注**（可选，默认关闭）：参数面板「标注」开关。三种样式 `(1) (2) (3)` / `(a) (b) (c)` / `(I) (II) (III)`，
  字体固定 Times New Roman，字号随构图宽度自适应（约 2.2%），文字颜色可选（默认黑）。从原图开始编号，
  各子图按排列顺序依次编号，统一放在每张图的左上角内侧；预览中是一层覆盖整个构图的 `<svg><text>`，
  导出时是同样的 `<text>` 节点（白色细衬边保证在任何底色上可读）
- **导出**（`src/lib/export.js`）：参数面板底部的常驻导出栏
  - 只输出 PNG；分辨率 1× / 2× / 3×（1× = 原图分辨率；超过 8000 万像素自动降倍率）
  - PNG 由浏览器原生 SVG → PNG 生成，不依赖 canvg 等第三方库；SVG 仅作为浏览器内的中间产物，
    不对外输出（曾提供过 SVG 导出，但 WPS、Word 等常用软件对 SVG 支持参差，会出现丢图、丢标注，故移除）
  - 文件名 `plotbuddy-{x}-{时间戳}.png`，时间戳形如 `20251225-143012`；单图 x = 1，
    批量「导出全部 N 张」时 x 依次为 1…N（同一批次共用同一时间戳）
  - 「导出」按钮 / `Enter` 键导出预览区当前显示的范围（预览切到「全部 N 张」时即导出全部）
  - 批量导出时浏览器可能询问「是否允许下载多个文件」，允许即可

## 后续阶段（尚未实现）

1. 预设模板的前端界面与套用（后端接口已就绪）
2. 标注位置 / 字号可调、子图标题、图注等排版选项
3. 滑块拖动过程的实时预览不占撤销记录（目前每次 `input` 事件都会入栈）
4. 矢量导出：SVG 文件在常用办公软件中兼容性差，若有矢量需求可考虑输出 PDF

## 预览与导出的实现方式

**预览**用 DOM/CSS：子图是一个固定尺寸的 `<div overflow:hidden>`，内部放同一张 `<img>`，
尺寸 = 原图显示尺寸 × zoom，再用 `left/top` 把框选区域推到容器左上角。浏览器负责重采样。
标注是一层 `<svg>`（`viewBox` 即模型坐标）里的 `<text>`，随构图整体缩放。

**导出**用 SVG 做中间层：`figureToSvg()` 把同一份模型序列化为 SVG 1.1 文档（白底 `<rect>`、
`<image xlink:href>`、区域 `<rect>`、`<clipPath>` + `<g>` 子图、两层 `<text>` 标注），装进 `<img>` 后一次性
`drawImage` 到同尺寸 `<canvas>` 再 `toBlob` 得到 PNG —— 这是项目中唯一的 canvas 调用，仅做光栅化。
SVG 字符串只在浏览器内使用，不作为文件输出。

## 后端接口说明

预设模板接口目前**无鉴权**，仅适合本地或可信内网使用。接口只接受 JSON 配置，
请求体上限见 `settings.PRESET_MAX_BYTES`；接入团队协作前应加上认证。
