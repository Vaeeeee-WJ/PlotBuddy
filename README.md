<div align="center">

# PlotBuddy

**为论文插图生成局部细节放大图**

在原图上框选关注区域，自动生成与原图对齐、等比放大、可带编号标注的放大子图，并导出为可直接排版的 PNG。

[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-PlotBuddy-2ea44f?logo=githubpages&logoColor=fff)](https://vaeeeee-wj.github.io/PlotBuddy/)
[![Vue 3](https://img.shields.io/badge/Vue-3-4FC08D?logo=vuedotjs&logoColor=fff)](web/frontend/)
[![Django](https://img.shields.io/badge/Django-5.2-092E20?logo=django&logoColor=fff)](web/)

[在线体验](https://vaeeeee-wj.github.io/PlotBuddy/)
· [Web 版](#web-版)
· [桌面版](#桌面版)

</div>

## 简介

论文插图往往需要同时呈现「整体」与「局部」：一张全幅图，加上若干放大后的细节子图。手工在排版软件中裁切、对齐、编号既繁琐，也难以在多张图之间保持一致。PlotBuddy 将这一流程收敛为三步：**框选区域 → 调整参数 → 导出 PNG**。

本项目提供两种形态：

- **Web 版（PlotBuddy）**：基于 Vue 3 的浏览器应用。所有图片处理均在浏览器本地完成，不上传服务器；打开网页即可使用，支持实时预览、批量处理与高分辨率导出。
- **桌面版（PlotCubby）**：基于 Python / Tkinter 的单文件工具，适合对同一文件夹下的大量同尺寸图片进行批量处理。

## Web 版

### 在线使用

打开 <https://vaeeeee-wj.github.io/PlotBuddy/>，拖入或选择 PNG / JPG / WebP 图片即可开始，无需安装任何软件。


## 项目结构

```
PlotBuddy/
├── plotcubby.py                 # 桌面版 PlotCubby（Python / Tkinter / OpenCV）
├── image/                       # README 示例图
├── web/                         # Web 版
│   ├── manage.py
│   ├── backend/                 # Django：配置、URL、SPA 托管
│   ├── presets/                 # 预设模板 CRUD 接口（仅 JSON，不存图片）
│   ├── scripts/                 # 端到端测试与校验脚本
│   └── frontend/                # Vue 3 + Vite
│       └── src/
│           ├── lib/             # 纯函数：几何、布局、效果图模型、标注、导出、图片加载
│           ├── composables/     # 编辑器状态、撤销 / 重做
│           ├── components/      # ImageStage、PreviewCanvas、ZoomInspector、ParamPanel、DropZone
│           ├── styles/          # 设计变量与样式
│           └── tests/           # 测试环境与整体用例
└── .github/workflows/pages.yml  # GitHub Pages 自动发布
```


### 本地运行

环境要求：Python 3.10+（Django 5.2）、Node.js 18+（Vite 5）。建议在虚拟环境中安装 Python 依赖。

```bash
# 1. 安装依赖并初始化数据库
cd web
pip install -r requirements.txt
python manage.py migrate

# 2. 构建前端
cd frontend
npm install
npm run build                 # 输出到 frontend/dist，由 Django 托管

# 3. 启动服务
cd ..
python manage.py runserver    # http://127.0.0.1:8000
```

前端热更新开发：在 `web/frontend` 下执行 `npm run dev`（<http://127.0.0.1:5173>，`/api` 请求代理到 8000 端口）。

更详细的模块说明、拼接规则与导出实现见 [web/README.md](web/README.md)。

## 桌面版 


## ✨ 功能特点

* 🔍 **多区域放大**：支持同时选择并放大最多 4 个不同区域
* 🎨 **自定义边框**：为每个放大区域设置不同的边框颜色和线宽
* 📐 **灵活布局**：放大区域可放在原图的上/下/左/右任意一侧
* 📁 **批量处理**：支持对同一文件夹下的多张同尺寸图片批量操作
* 🖼 **高质量输出**：使用双线性插值确保放大图像平滑自然
* 🧭 **交互式界面**：直观的参数设置对话框与保存选项
* ⚡ **实时预览**：框选区域时实时显示放大效果

---

## 🛠 安装要求

### 📦 依赖库

```bash
python >= 3.6  
opencv-python  
numpy  
pillow  
tkinter （通常随 Python 安装）
```

### 🔧 安装依赖

```bash
pip install opencv-python numpy pillow
```

---

## 🚀 使用说明

1. **启动程序**

   ```bash
   python plotcubby.py
   ```

2. **选择图片**
   启动后将弹出文件选择框，选择目标图像。

3. **参数设置**
   配置如下参数：

   * 放大区域个数（1-4）
   * 线宽（1-10 px）
   * 放大区域位置（上/下/左/右）
   * 区域间距
   * 各区域边框颜色 🎨

4. **选择放大区域**
   用鼠标左键框选感兴趣区域，依次完成所有设置的区域选择。

5. **保存结果**

   * 💾 保存当前结果
   * 🗂 保存并批量处理其他图片
   * ❌ 不保存，直接退出

---

## ⌨️ 快捷键

| 快捷键 | 功能说明           |
| ------ | ------------------ |
| `q`    | 退出程序           |
| `c`    | 取消当前选择       |
| `s`    | 保存当前结果       |
| `p`    | 重新打开参数设置框 |

---

## 📑 批量处理说明

📌 批量处理适用于对同一尺寸的图像应用相同的放大设置：

1. 在保存对话框中选择 **保存并批量处理其他图像**
2. 选择图片文件夹
3. 结果将保存至该目录下的 `Result/` 文件夹中

> ⚠️ **注意**：所有图像需尺寸一致，且文件名不同。

---

## 📷 效果展示

以下是 PlotCubby 在论文图像放大中的效果图示例：
![1747842622653](image/README/1747842622653.gif)
![1747842737611](image/README/1747842737611.png)
![1747842763266](image/README/1747842763266.png)
---

## 💡 应用场景

* 🧪 科学论文：放大实验图像中的关键细节
* 🧑‍🏫 教学演示：幻灯片中细节展示更清晰

---

## ⚙️ 工作原理

1. 用户框选原图中的关注区域
2. 程序提取并放大区域内容
3. 添加边框，并按设定布局嵌入原图
4. 多区域时自动计算间距与排布方式

---

## ❓ 常见问题

**Q: 放大区域显示不完整？**
A: 区域不要贴近图像边缘，留出边框空间。

**Q: 批量处理出错？**
A: 确保图片尺寸一致，且仅包含图像文件。

**Q: 如何改变放大比例？**
A: 程序会根据图像尺寸和区域自动调整缩放比例。