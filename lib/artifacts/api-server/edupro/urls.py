from django.urls import path, include, re_path
from api.views import frontend

urlpatterns = [
    path("api/", include("api.urls")),

    # Everything else is handled by the built LMS frontend (SPA routing).
    re_path(r"^(?P<path>.*)$", frontend.spa),
]
