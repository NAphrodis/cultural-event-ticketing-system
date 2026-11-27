
"""
Main URL configuration for Cultural Event Ticketing System.
"""

from django.contrib import admin
from django.urls import include, path


urlpatterns = [
    path("admin/", admin.site.urls),

    # Cultural Event Ticketing REST API
    path("api/", include("ticketing.urls")),
]
