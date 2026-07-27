"""API URLs for Projects Dashboard."""

from django.urls import path, include
from rest_framework.routers import DefaultRouter
from api.views import (
    ProjectViewSet,
    TaskViewSet,
    DependencyViewSet,
    StatusUpdateViewSet,
    AgentViewSet,
    AgentSessionViewSet,
    DashboardStatsView,
    HeartbeatView,
)

router = DefaultRouter()
router.register(r"agents", AgentViewSet)
router.register(r"projects", ProjectViewSet)
router.register(r"tasks", TaskViewSet)
router.register(r"dependencies", DependencyViewSet)
router.register(r"status-updates", StatusUpdateViewSet)
router.register(r"sessions", AgentSessionViewSet)

urlpatterns = [
    path("", include(router.urls)),
    path("dashboard/stats/", DashboardStatsView.as_view(), name="dashboard-stats"),
    path("heartbeat/", HeartbeatView.as_view(), name="agent-heartbeat"),
]