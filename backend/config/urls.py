"""URL configuration for Projects Dashboard."""

from django.contrib import admin
from django.urls import path, include, re_path
from django.views.static import serve
from django.http import HttpResponse
from django.conf import settings
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
import os

def serve_spa(request, path="", document_root=None):
    """Serve the SPA index.html with no-cache headers."""
    response = serve(request, path=path, document_root=document_root)
    if path == "index.html" or request.path in ("/", ""):
        response["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response["Pragma"] = "no-cache"
        response["Expires"] = "0"
    return response

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("api.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
]

# Serve React SPA for all non-API, non-admin, non-static routes
frontend_build = os.path.join(settings.BASE_DIR, "staticfiles")
frontend_index = os.path.join(frontend_build, "index.html")

if os.path.exists(frontend_index):
    # Serve static assets directly
    urlpatterns += [
        path("assets/<path:path>", serve, {"document_root": os.path.join(frontend_build, "assets")}),
        path("favicon.svg", serve, {"document_root": frontend_build}),
        path("icons.svg", serve, {"document_root": frontend_build}),
        # SPA catch-all — must be last. Serves index.html for any non-API, non-admin route.
        re_path(r"^(?!admin/|api/|static/|assets/|favicon|icons).*$",
                lambda request: serve_spa(request, path="index.html", document_root=frontend_build)),
    ]
