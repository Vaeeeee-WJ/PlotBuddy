from django.contrib import admin
from django.urls import include, path

from .views import index

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/presets/", include("presets.urls")),
    path("", index, name="index"),
    path("<path:path>", index, name="index-path"),
]
