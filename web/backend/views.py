from pathlib import Path

from django.http import FileResponse, HttpResponseNotFound
from django.views.decorators.http import require_GET

DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


def _serve_index():
    index_file = DIST / "index.html"
    if not index_file.is_file():
        return HttpResponseNotFound(
            "前端尚未构建。请在 frontend/ 目录运行 `npm install && npm run build`。"
        )
    return FileResponse(index_file.open("rb"), filename="index.html")


@require_GET
def index(request, path=""):
    """托管 Vite 构建产物（单页应用入口）。

    先尝试直接匹配 dist 中的静态文件（assets/*、favicon 等），
    否则返回 index.html 交给前端路由处理。
    路径经过解析后必须仍位于 dist 内，防止目录穿越。
    """
    if path and ".." not in path:
        candidate = (DIST / path).resolve()
        if DIST.resolve() in candidate.parents and candidate.is_file():
            return FileResponse(candidate.open("rb"), filename=candidate.name)
    return _serve_index()
