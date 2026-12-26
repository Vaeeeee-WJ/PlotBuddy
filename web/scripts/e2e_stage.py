"""Playwright 端到端验证：上传图片 → 框选 → 截图 → 标注 → 导出。
用于确认 DOM/CSS/SVG 方案在真实浏览器中的表现。"""
import re
import struct
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8000/"
SAMPLE = Path(__file__).resolve().parent.parent / "frontend" / "public" / "sample-figure.png"
OUT = Path(__file__).resolve().parent / "shots"
OUT.mkdir(exist_ok=True)


def drag(page, x0, y0, x1, y1):
    page.mouse.move(x0, y0)
    page.mouse.down()
    page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, steps=6)
    page.mouse.move(x1, y1, steps=6)
    page.mouse.up()


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1400, "height": 900}, device_scale_factor=2)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        # 1. 空状态
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(1800)  # 等待入场动画结束
        page.screenshot(path=OUT / "01-empty.png")
        assert page.get_by_text("本地处理").count() > 0, "隐私说明缺失"
        print("ok  01 empty state")

        # 2. 上传图片
        page.set_input_files("input[type=file]", str(SAMPLE))
        img = page.locator("img.stage-frame__img")
        img.wait_for(state="visible", timeout=8000)
        page.wait_for_timeout(300)
        box = img.bounding_box()
        nw = img.evaluate("el => el.naturalWidth")
        print(f"ok  02 image loaded  {box['width']:.0f}x{box['height']:.0f} css px (natural {nw} wide)")
        assert box["width"] > 400, "图片未正确渲染"

        # 3. 先把区域个数调到 2，再框选两个区域
        page.get_by_role("button", name="增加放大区域个数").click()
        assert page.locator(".stepper__value").first.inner_text().strip() == "2"

        # 第一个区域：左图局部
        drag(
            page,
            box["x"] + box["width"] * 0.18,
            box["y"] + box["height"] * 0.22,
            box["x"] + box["width"] * 0.40,
            box["y"] + box["height"] * 0.62,
        )
        # 第二个区域：右图散点局部
        drag(
            page,
            box["x"] + box["width"] * 0.62,
            box["y"] + box["height"] * 0.35,
            box["x"] + box["width"] * 0.84,
            box["y"] + box["height"] * 0.80,
        )
        regions = page.locator(".region:not(.region--draft)")
        page.wait_for_timeout(200)
        assert regions.count() == 2, f"期望 2 个区域，实际 {regions.count()}"
        colors = [regions.nth(i).evaluate("el => getComputedStyle(el).borderTopColor") for i in range(2)]
        print(f"ok  03 two regions drawn  colors={colors}")
        assert colors[0] == "rgb(229, 57, 53)", colors[0]   # #E53935
        assert colors[1] == "rgb(30, 136, 229)", colors[1]   # #1E88E5

        # 4. 已达上限：第三次拖拽不应创建区域
        drag(
            page,
            box["x"] + box["width"] * 0.45,
            box["y"] + box["height"] * 0.45,
            box["x"] + box["width"] * 0.55,
            box["y"] + box["height"] * 0.55,
        )
        assert regions.count() == 2, "超出上限时不应新建区域"
        print("ok  04 cap enforced (3rd drag ignored)")

        # 5. 拖动第一个区域移动
        r0 = regions.nth(0).bounding_box()
        drag(page, r0["x"] + r0["width"] / 2, r0["y"] + r0["height"] / 2,
             r0["x"] + r0["width"] / 2 + 40, r0["y"] + r0["height"] / 2 + 20)
        r0b = regions.nth(0).bounding_box()
        assert abs(r0b["x"] - r0["x"] - 40) < 3 and abs(r0b["y"] - r0["y"] - 20) < 3, (r0, r0b)
        print("ok  05 region moved by drag")

        # 6. 撤销移动
        page.keyboard.press("Control+z")
        page.wait_for_timeout(100)
        r0c = regions.nth(0).bounding_box()
        assert abs(r0c["x"] - r0["x"]) < 1 and abs(r0c["y"] - r0["y"]) < 1, (r0, r0c)
        print("ok  06 undo restored position")

        # 7. 点选第一个区域并截图（显示手柄）
        regions.nth(0).click()
        page.wait_for_timeout(150)
        page.screenshot(path=OUT / "07-light-two-regions.png")

        # 7b. 实时预览：2 个等高子图拼在原图下方，首尾与原图对齐，没有引导线
        insets = page.locator(".preview__inset")
        page.wait_for_timeout(250)
        assert insets.count() == 2, f"预览子图数量 {insets.count()} != 2"
        assert page.locator(".preview__lines").count() == 0, "不应再有引导线"
        main = page.locator(".preview__img").bounding_box()
        boxes = [insets.nth(i).bounding_box() for i in range(2)]
        for i, ib in enumerate(boxes):
            assert ib["y"] >= main["y"] + main["height"] - 1, f"子图 {i} 不在原图下方: {ib} vs {main}"
        assert abs(boxes[0]["x"] - main["x"]) < 1.5, ("首个子图未与原图左对齐", boxes[0], main)
        assert abs(boxes[1]["x"] + boxes[1]["width"] - main["x"] - main["width"]) < 1.5, ("末尾子图未与原图右对齐", boxes[1], main)
        assert abs(boxes[0]["height"] - boxes[1]["height"]) < 1.5, ("子图应等高", boxes)
        assert boxes[1]["x"] > boxes[0]["x"] + boxes[0]["width"], "子图之间应有间距"
        # 子图边框颜色与区域颜色一致
        oc = [insets.nth(i).evaluate("el => getComputedStyle(el).outlineColor") for i in range(2)]
        assert oc[0] == "rgb(229, 57, 53)" and oc[1] == "rgb(30, 136, 229)", oc
        print(f"ok  07b preview: 2 equal-height insets below image, aligned, no leader lines, outlines {oc}")

        # 7c. 切换方向到「右」→ 子图应移到原图右侧，等宽、首尾与原图上下对齐
        page.get_by_role("button", name="右", exact=True).click()
        page.wait_for_timeout(250)
        main_r = page.locator(".preview__img").bounding_box()
        rboxes = [insets.nth(i).bounding_box() for i in range(2)]
        for i, ib in enumerate(rboxes):
            assert ib["x"] >= main_r["x"] + main_r["width"] - 1, f"方向=右 时子图 {i} 不在右侧: {ib} vs {main_r}"
        assert abs(rboxes[0]["width"] - rboxes[1]["width"]) < 1.5, ("子图应等宽", rboxes)
        assert abs(rboxes[0]["y"] - main_r["y"]) < 1.5, ("首个子图未与原图上对齐", rboxes[0], main_r)
        print("ok  07c direction=right moved insets beside image")
        page.screenshot(path=OUT / "07d-right.png")
        page.get_by_role("button", name="下", exact=True).click()
        page.wait_for_timeout(200)
        main = page.locator(".preview__img").bounding_box()

        # 7d. 调整子图间距 → 间距越大，子图越矮（放大倍率越低）。间距以原图像素计，范围随图片宽度变化
        ib0 = insets.nth(0).bounding_box()
        slider = page.locator("input[type=range]").nth(0)  # 第一个滑块 = 子图间距
        gap_max = int(slider.get_attribute("max"))
        slider.fill(str(gap_max))
        page.wait_for_timeout(250)
        ib1 = insets.nth(0).bounding_box()
        assert ib1["height"] < ib0["height"] * 0.85, (ib0, ib1)
        slider.fill("10")
        page.wait_for_timeout(250)
        ib2 = insets.nth(0).bounding_box()
        assert ib2["height"] > ib1["height"] * 1.2, (ib1, ib2)
        print(f"ok  07d gap 24→{gap_max}→10 changed inset height {ib0['height']:.0f}→{ib1['height']:.0f}→{ib2['height']:.0f}")
        slider.fill("24")
        page.wait_for_timeout(200)

        # 7d2. 子图内容必须与区域一一对应：内部 img 宽 ≈ 子图外框宽 / 区域宽度占比（不额外放大）
        frac = int(page.locator(".region-list__size").nth(0).inner_text().split("%")[0]) / 100
        inner_w = insets.nth(0).locator("img").evaluate("el => el.getBoundingClientRect().width")
        outer_w = insets.nth(0).bounding_box()["width"]
        assert abs(inner_w * frac - outer_w) < outer_w * 0.03, ("子图内容缩放与区域不一致", inner_w, outer_w, frac)
        print(f"ok  07d2 inset content matches region (inner {inner_w:.0f}px × {frac:.2f} ≈ outer {outer_w:.0f}px)")

        # 7d3. 子图与原图间距：默认 0（紧贴），调到 80（原图像素）后预览中的距离 = 80 × 显示比例
        main = page.locator(".preview__img").bounding_box()
        inset_y = lambda: insets.nth(0).bounding_box()["y"]
        gap0 = inset_y() - (main["y"] + main["height"])
        assert abs(gap0) < 2, f"默认间距应为 0，实际 {gap0}"
        unit = main["width"] / nw  # 预览中每个原图像素对应的 CSS 像素
        page.locator("input[type=range]").nth(1).fill("80")
        page.wait_for_timeout(250)
        main2 = page.locator(".preview__img").bounding_box()
        gap1 = inset_y() - (main2["y"] + main2["height"])
        assert abs(gap1 - 80 * unit) < 3, f"间距 80（原图像素）应显示为 {80 * unit:.1f}px，实际 {gap1}"
        page.locator("input[type=range]").nth(1).fill("0")
        page.wait_for_timeout(200)
        print(f"ok  07d3 strip gap 0 → 80 → 0 (80 original px = {80 * unit:.1f} css px in preview)")

        # 7e. 删除一个区域 → 预览同步（先让焦点离开滑块，否则 Delete 会被滑块吃掉）
        page.locator("body").click(position={"x": 5, "y": 5})
        page.locator(".region").nth(1).click()
        page.keyboard.press("Delete")
        page.wait_for_timeout(250)
        assert insets.count() == 1
        print("ok  07e preview follows region deletion")
        page.keyboard.press("Control+z")
        page.wait_for_timeout(250)
        assert insets.count() == 2

        # 7f. 局部放大检视器：与原图同宽，跟随当前激活区域
        ibox = page.locator(".inspector__box")
        assert ibox.count() == 1, "缺少局部放大检视器"
        page.locator(".region").nth(1).click()
        page.wait_for_timeout(150)
        assert "区域 2" in page.locator(".inspector__meta").inner_text(), "检视器应显示当前激活的区域 2"
        ib = ibox.bounding_box()
        img_box = img.bounding_box()
        # 区域 1 较高（238×180 px），放大到 200px 高度上限后按高度适配，宽度不超过原图显示宽
        assert ib["height"] <= 200.5 and 0 < ib["width"] <= img_box["width"] + 1, (ib, img_box)
        page.locator(".region").nth(0).click()
        page.wait_for_timeout(150)
        assert "区域 1" in page.locator(".inspector__meta").inner_text()
        print(f"ok  07f inspector follows active region, box {ib['width']:.0f}x{ib['height']:.0f} (image {img_box['width']:.0f} wide)")
        page.screenshot(path=OUT / "07g-inspector.png")

        # 7h. 批量处理：追加两张图 → 共用区域与样式；预览切换到「全部」
        extra = OUT / "batch-copy.png"
        extra.write_bytes(SAMPLE.read_bytes())
        page.locator("input[type=file]").set_input_files([str(extra), str(SAMPLE)])
        page.wait_for_timeout(600)
        rows = page.locator(".batch__row")
        assert rows.count() == 3, f"批量预览应有 3 行，实际 {rows.count()}"
        assert page.locator(".batch-list__item").count() == 3
        assert rows.nth(1).locator(".preview__inset").count() == 2, "批量行应复用同一组区域"
        page.screenshot(path=OUT / "07h-batch.png")
        page.get_by_role("button", name="当前图", exact=True).click()
        page.wait_for_timeout(200)
        assert page.locator(".preview").count() == 1 and rows.count() == 0
        page.locator(".batch-list__item").nth(1).get_by_role("button", name="移除").click()
        page.wait_for_timeout(200)
        assert page.locator(".batch-list__item").count() == 2
        extra.unlink(missing_ok=True)
        print("ok  07h batch: 3 rows share regions; single view; remove one image")

        # 7i. 编号标注：默认关闭 → 开启后原图 (1)，子图依次 (2)(3)，位于各图左上角；样式与颜色实时生效
        assert page.locator(".preview__labels").count() == 0, "标注默认不应显示"
        page.locator(".panel__head .toggle__track").click()
        page.wait_for_timeout(250)
        texts = page.locator(".preview__labels text")
        assert texts.count() == 3, f"标注数量 {texts.count()} != 3"
        got = [texts.nth(i).text_content() for i in range(3)]
        assert got == ["(1)", "(2)", "(3)"], got
        fs = float(texts.nth(0).evaluate("el => parseFloat(getComputedStyle(el).fontSize)"))
        main = page.locator(".preview__img").bounding_box()
        tb = texts.nth(0).bounding_box()
        assert main["x"] <= tb["x"] <= main["x"] + fs and main["y"] <= tb["y"] <= main["y"] + fs, ("原图标注不在左上角", tb, main, fs)
        ib0 = insets.nth(0).bounding_box()
        tb1 = texts.nth(1).bounding_box()
        assert abs(tb1["x"] - ib0["x"]) < fs and abs(tb1["y"] - ib0["y"]) < fs, ("子图标注不在左上角", tb1, ib0)
        page.get_by_role("button", name="(I) (II) (III)").click()
        page.wait_for_timeout(150)
        assert [texts.nth(i).text_content() for i in range(3)] == ["(I)", "(II)", "(III)"]
        ff = texts.nth(0).evaluate("el => getComputedStyle(el).fontFamily")
        assert "Times New Roman" in ff, ff
        page.locator("input[aria-label=标注颜色]").evaluate(
            "el => { el.value = '#112233'; el.dispatchEvent(new Event('input', { bubbles: true })) }"
        )
        page.wait_for_timeout(150)
        assert texts.nth(0).evaluate("el => getComputedStyle(el).fill") == "rgb(17, 34, 51)"
        page.screenshot(path=OUT / "07i-labels.png")
        print(f"ok  07i labels: {got} → roman, Times New Roman {fs:.0f}px, color live")

        # 7j. 导出：只提供 PNG（plotbuddy-1-时间戳.png，宽度 = 原图 + 两侧线宽）；2× 分辨率；Enter 快捷键；批量全部导出
        assert page.get_by_role("group", name="导出格式").count() == 0, "不应再有格式选择"
        assert page.get_by_text("SVG", exact=True).count() == 0, "界面上不应再出现 SVG"
        with page.expect_download() as dl:
            page.get_by_role("button", name=re.compile(r"^导出 PNG")).click()
        d = dl.value
        assert re.fullmatch(r"plotbuddy-1-\d{8}-\d{6}\.png", d.suggested_filename), d.suggested_filename
        png = OUT / "export-1x.png"
        d.save_as(png)
        data = png.read_bytes()
        assert data[:8] == b"\x89PNG\r\n\x1a\n", "不是 PNG 文件"
        w, h = struct.unpack(">II", data[16:24])
        assert abs(w - (nw + 4)) <= 1, (f"导出宽度 {w} != 原图 {nw} + 4")
        assert page.locator(".panel__error").count() == 0

        page.get_by_role("button", name="2×", exact=True).click()
        with page.expect_download() as dl2:
            page.get_by_role("button", name=re.compile(r"^导出 PNG")).click()
        d2 = dl2.value
        assert re.fullmatch(r"plotbuddy-1-\d{8}-\d{6}\.png", d2.suggested_filename), d2.suggested_filename
        png2 = OUT / "export-2x.png"
        d2.save_as(png2)
        w2, h2 = struct.unpack(">II", png2.read_bytes()[16:24])
        assert abs(w2 - (2 * nw + 8)) <= 1, (f"2× 导出宽度 {w2} != 2 × 原图 {nw} + 8")

        page.get_by_role("button", name="1×", exact=True).click()
        page.locator("body").click(position={"x": 5, "y": 5})
        with page.expect_download() as dl3:
            page.keyboard.press("Enter")
        assert dl3.value.suggested_filename.endswith(".png")
        print(f"ok  07j export (png only): {w}x{h} (1×), {w2}x{h2} (2×), Enter shortcut")

        got = []
        page.on("download", lambda x: got.append(x.suggested_filename))
        page.get_by_role("button", name="导出全部 2 张").click()
        page.wait_for_timeout(2500)
        got.sort()
        assert len(got) == 2 and got[0].startswith("plotbuddy-1-") and got[1].startswith("plotbuddy-2-"), got
        assert all(f.endswith(".png") for f in got), got
        print(f"ok  07j export all: {got}")
        page.locator(".panel__head .toggle__track").click()  # 关闭标注，恢复默认
        page.wait_for_timeout(150)

        # 8. 暗色模式
        page.get_by_role("button", name="切换到暗色主题").click()
        page.wait_for_timeout(350)
        page.screenshot(path=OUT / "08-dark-two-regions.png")
        assert page.evaluate("document.documentElement.dataset.theme") == "dark"
        print("ok  08 dark theme")

        # 9. 窄屏布局
        page.set_viewport_size({"width": 820, "height": 1100})
        page.wait_for_timeout(300)
        page.screenshot(path=OUT / "09-narrow.png")
        print("ok  09 narrow layout")

        # 10. 控制台错误
        if errors:
            print("CONSOLE ERRORS:", errors)
            sys.exit(1)
        print("ok  10 no console errors")
        browser.close()


if __name__ == "__main__":
    main()
