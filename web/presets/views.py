from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .models import Preset


def _serialize(preset):
    return {
        "id": preset.id,
        "name": preset.name,
        "config": preset.config,
        "image_size": preset.image_size,
        "created_at": preset.created_at.isoformat(),
        "updated_at": preset.updated_at.isoformat(),
    }


@csrf_exempt
@require_http_methods(["GET", "POST"])
def preset_list(request):
    """GET 列出所有模板；POST 新建模板（仅 JSON 配置，不含图片）。"""
    if request.method == "GET":
        return JsonResponse({"presets": [_serialize(p) for p in Preset.objects.all()]})

    import json

    try:
        body = json.loads(request.body.decode("utf-8") or "{}")
    except (UnicodeDecodeError, json.JSONDecodeError):
        return JsonResponse({"error": "请求体不是合法的 JSON"}, status=400)

    name = (body.get("name") or "").strip()
    config = body.get("config")
    if not name:
        return JsonResponse({"error": "模板名称不能为空"}, status=400)
    if not isinstance(config, dict):
        return JsonResponse({"error": "config 必须是 JSON 对象"}, status=400)

    preset = Preset.objects.create(
        name=name,
        config=config,
        image_size=body.get("image_size") if isinstance(body.get("image_size"), dict) else None,
    )
    return JsonResponse(_serialize(preset), status=201)


@csrf_exempt
@require_http_methods(["GET", "PUT", "DELETE"])
def preset_detail(request, pk):
    """读取 / 更新 / 删除单个模板。"""
    import json

    try:
        preset = Preset.objects.get(pk=pk)
    except Preset.DoesNotExist:
        return JsonResponse({"error": "模板不存在"}, status=404)

    if request.method == "GET":
        return JsonResponse(_serialize(preset))

    if request.method == "DELETE":
        preset.delete()
        return JsonResponse({"deleted": True})

    try:
        body = json.loads(request.body.decode("utf-8") or "{}")
    except (UnicodeDecodeError, json.JSONDecodeError):
        return JsonResponse({"error": "请求体不是合法的 JSON"}, status=400)

    if "name" in body:
        new_name = (body.get("name") or "").strip()
        if not new_name:
            return JsonResponse({"error": "模板名称不能为空"}, status=400)
        preset.name = new_name
    if "config" in body:
        if not isinstance(body["config"], dict):
            return JsonResponse({"error": "config 必须是 JSON 对象"}, status=400)
        preset.config = body["config"]
    if "image_size" in body:
        preset.image_size = body["image_size"] if isinstance(body["image_size"], dict) else None

    preset.save()
    return JsonResponse(_serialize(preset))
