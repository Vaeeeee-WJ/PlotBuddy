from django.urls import path

from . import views

urlpatterns = [
    path("", views.preset_list, name="preset-list"),
    path("<int:pk>/", views.preset_detail, name="preset-detail"),
]
