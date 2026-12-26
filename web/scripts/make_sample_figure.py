"""生成一张用于测试 PlotBuddy 的「论文风格」插图（含可放大的局部细节）。"""
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.rcParams.update({
    "font.family": "serif",
    "font.size": 9,
    "axes.linewidth": 0.8,
    "figure.dpi": 150,
})

x = np.linspace(0, 10, 600)
rng = np.random.default_rng(7)

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(7.2, 3.0))

# 左：带局部尖峰的衰减曲线
y1 = np.exp(-0.25 * x) * np.sin(3 * x) + 0.04 * rng.standard_normal(x.size)
y2 = np.exp(-0.4 * x) * np.cos(2.2 * x) + 0.04 * rng.standard_normal(x.size)
ax1.plot(x, y1, label=r"$\alpha=0.25$", lw=1.2, color="#1E88E5")
ax1.plot(x, y2, label=r"$\alpha=0.40$", lw=1.2, color="#E53935")
ax1.set_xlabel("Time $t$ (s)")
ax1.set_ylabel("Amplitude $A(t)$")
ax1.set_xlim(0, 10)
ax1.legend(frameon=False, loc="upper right")
ax1.set_title("(a) Damped oscillation", fontsize=9)

# 右：带密集散点的相图（适合放大局部）
n = 900
u = rng.normal(size=(n, 2))
u[:, 1] += 0.6 * np.sin(2.5 * u[:, 0])
ax2.scatter(u[:, 0], u[:, 1], s=6, alpha=0.55, color="#43A047", edgecolors="none")
ax2.set_xlabel(r"$x_1$")
ax2.set_ylabel(r"$x_2$")
ax2.set_title("(b) Phase portrait", fontsize=9)

for ax in (ax1, ax2):
    ax.tick_params(direction="in", length=3, width=0.7)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)

fig.tight_layout(pad=0.6)
fig.savefig("F:/PlotBuddy/web/frontend/public/sample-figure.png", dpi=150)
print("saved sample-figure.png")
