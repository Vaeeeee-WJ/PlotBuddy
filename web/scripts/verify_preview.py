"""验证实时预览截图：子图边框、引导线、面板布局。"""
from pathlib import Path
from PIL import Image

SHOTS = Path(__file__).resolve().parent / "shots"


def avg(im, box):
    return tuple(round(v) for v in im.crop(box).resize((1, 1)).getpixel((0, 0)))


def count(im, rgb, box=None, tol=3, step=2):
    px = im.load()
    x0, y0, x1, y1 = box or (0, 0, im.size[0], im.size[1])
    n = 0
    for y in range(y0, y1, step):
        for x in range(x0, x1, step):
            r, g, b = px[x, y][:3]
            if abs(r - rgb[0]) <= tol and abs(g - rgb[1]) <= tol and abs(b - rgb[2]) <= tol:
                n += 1
    return n


RED, BLUE = (229, 57, 53), (30, 136, 229)
light = Image.open(SHOTS / "07-light-two-regions.png").convert("RGB")
W, H = light.size
print("size", light.size)

# 左侧编辑舞台里应该有红/蓝边框；右侧预览里也应有红/蓝边框 + 虚线引导线
left = (0, 0, W // 2, H)
right = (W // 2, 0, W, H)
print("left  red/blue px:", count(light, RED, left), count(light, BLUE, left))
print("right red/blue px:", count(light, RED, right), count(light, BLUE, right))
assert count(light, RED, left) > 500 and count(light, BLUE, left) > 300, "编辑舞台缺少区域边框"
assert count(light, RED, right) > 300 and count(light, BLUE, right) > 200, "预览缺少子图边框/引导线"
print("ok  编辑舞台与预览都包含两种区域色")

# 三个分区：从 header 下方一行扫描，应找到两条竖直分隔线（stage|preview|panel）
px = light.load()
y = 60 * 2  # header 下方
prev_white = None
edges = []
for x in range(0, W, 2):
    r, g, b = px[x, y][:3]
    is_sep = (abs(r - 217) < 14 and abs(g - 221) < 14 and abs(b - 227) < 14) or (r < 235 and g < 238)
    if is_sep and not prev_white:
        edges.append(x)
    prev_white = is_sep
print("vertical separator candidates (css px):", [round(e / 2) for e in edges][:8])
assert len(edges) >= 2, "应有至少两条分区线"
print("ok  三栏布局存在")

# 暗色截图：预览面板背景应为 surface-2 (#232830)
dark = Image.open(SHOTS / "08-dark-two-regions.png").convert("RGB")
d = avg(dark, (W // 2 + 20, 120 * 2, W // 2 + 80, 160 * 2))
print("dark preview-pane bg", d)
assert all(abs(d[i] - [35, 40, 48][i]) <= 6 for i in range(3)), d
print("ok  暗色预览面板背景正确")
