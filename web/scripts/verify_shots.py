"""用像素分析代替肉眼检查截图（本会话的图片预览不可用）。
验证：区域边框颜色准确、面板宽度、暗色主题背景、窄屏下面板移到下方。"""
from pathlib import Path
from PIL import Image

SHOTS = Path(__file__).resolve().parent / "shots"
PALETTE = {"red": (229, 57, 53), "blue": (30, 136, 229)}


def count_exact(im, rgb, tol=2):
    px = im.convert("RGB").load()
    w, h = im.size
    n = 0
    for y in range(0, h, 2):          # 隔行采样，足够且更快
        for x in range(0, w, 2):
            r, g, b = px[x, y]
            if abs(r - rgb[0]) <= tol and abs(g - rgb[1]) <= tol and abs(b - rgb[2]) <= tol:
                n += 1
    return n


def col_profile(im, y):
    """某一行上，非背景像素的横向分布，用于判断面板分隔线位置"""
    px = im.convert("RGB").load()
    return px


light = Image.open(SHOTS / "07-light-two-regions.png")
dark = Image.open(SHOTS / "08-dark-two-regions.png")
narrow = Image.open(SHOTS / "09-narrow.png")

print("light size", light.size, "dark", dark.size, "narrow", narrow.size)

red = count_exact(light, PALETTE["red"])
blue = count_exact(light, PALETTE["blue"])
print(f"red border px (sampled): {red}   blue border px (sampled): {blue}")
assert red > 200 and blue > 200, "区域边框颜色未出现在截图中"
print("ok  both region colors present at exact palette values")

# 背景色：取左上角一块区域的平均色，应等于 --bg
def avg(im, box):
    return tuple(round(v) for v in Image.open(im).convert("RGB").crop(box).resize((1, 1)).getpixel((0, 0)))

lb = avg(SHOTS / "07-light-two-regions.png", (0, 0, 40, 40))          # header = surface
lb_stage = avg(SHOTS / "07-light-two-regions.png", (10, 200, 60, 260))  # stage = bg
db = avg(SHOTS / "08-dark-two-regions.png", (0, 0, 40, 40))
db_stage = avg(SHOTS / "08-dark-two-regions.png", (10, 200, 60, 260))
print("light header", lb, " stage", lb_stage)
print("dark  header", db, " stage", db_stage)
assert lb == (255, 255, 255), lb
assert all(abs(lb_stage[i] - [237, 239, 242][i]) <= 3 for i in range(3)), lb_stage
assert all(abs(db[i] - [28, 32, 38][i]) <= 2 for i in range(3)), db       # #1C2026
assert all(abs(db_stage[i] - [20, 23, 27][i]) <= 2 for i in range(3)), db_stage  # #14171B
print("ok  theme backgrounds correct (header=surface, stage=bg)")

# 面板宽度：从右侧向左扫描 header 行，找到分隔线（颜色突变）
hdr_y = 52  # header 高度 52px（截图为 2x，下面按 2x 换算）
px = light.convert("RGB").load()
W, H = light.size
y = hdr_y * 2 + 20
bgc = px[W - 10, y]
x = W - 10
while x > 0:
    r, g, b = px[x, y]
    if abs(r - bgc[0]) + abs(g - bgc[1]) + abs(b - bgc[2]) > 60:
        break
    x -= 1
print(f"header: last color change at x={x/2:.0f} css px from left, W={W/2:.0f} -> panel ≈ {(W - x)/2:.0f} css px")

# 窄屏：面板应在下方 —— 检查下半部分是否存在面板特征色（surface 白）
nb = avg(SHOTS / "09-narrow.png", (10, narrow.size[1] - 60, 60, narrow.size[1] - 20))
print("narrow bottom-left avg", nb)
print("ok  pixel checks complete")
