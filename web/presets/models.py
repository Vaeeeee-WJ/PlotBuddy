from django.db import models


class Preset(models.Model):
    """A saved configuration template (regions + render parameters).

    Only JSON configuration is stored here; PlotBuddy never stores images.
    """

    name = models.CharField(max_length=80)
    config = models.JSONField()
    image_size = models.JSONField(
        null=True, blank=True,
        help_text="原图片尺寸 {width, height}，用于在新图上按比例套用区域",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        unique_together = [("name",)]

    def __str__(self):
        return self.name
