"""API views for Projects Dashboard."""

from rest_framework import viewsets, status, generics, parsers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from django.utils import timezone
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404

from projects.models import Agent, Project, ProjectFile, Task, Dependency, StatusUpdate, AgentSession
from api.serializers import (
    AgentSerializer,
    ProjectSerializer,
    ProjectListSerializer,
    ProjectFileSerializer,
    TaskSerializer,
    DependencySerializer,
    StatusUpdateSerializer,
    AgentSessionSerializer,
    HeartbeatSerializer,
)


class AgentViewSet(viewsets.ModelViewSet):
    queryset = Agent.objects.all()
    serializer_class = AgentSerializer


class ProjectViewSet(viewsets.ModelViewSet):
    queryset = Project.objects.select_related("lead", "owner").prefetch_related("tasks").all()
    filterset_fields = ["status", "priority", "lead"]
    search_fields = ["name", "description"]

    def get_serializer_class(self):
        if self.action == "list":
            return ProjectListSerializer
        return ProjectSerializer

    @action(detail=True, methods=["post"], parser_classes=[parsers.MultiPartParser])
    def upload_file(self, request, pk=None):
        """Upload a file to a project."""
        project = self.get_object()
        serializer = ProjectFileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uploaded_file = serializer.validated_data.get("file")
        serializer.save(
            project=project,
            name=uploaded_file.name if uploaded_file else "unnamed",
            file_size=uploaded_file.size if uploaded_file else 0,
            content_type=uploaded_file.content_type if uploaded_file else "",
            uploaded_by=request.user if request.user.is_authenticated else None,
        )
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def files(self, request, pk=None):
        """List files for a project."""
        project = self.get_object()
        files = project.files.all()
        serializer = ProjectFileSerializer(files, many=True)
        return Response(serializer.data)


class TaskViewSet(viewsets.ModelViewSet):
    queryset = Task.objects.select_related("project", "assigned_to", "parent_task").all()
    serializer_class = TaskSerializer
    filterset_fields = ["status", "project", "assigned_to"]
    search_fields = ["title", "description"]

    @action(detail=True, methods=["patch"])
    def move(self, request, pk=None):
        """Move a task to a new status (for Kanban drag-drop)."""
        task = self.get_object()
        new_status = request.data.get("status")
        if new_status not in dict(Task.STATUS_CHOICES).keys():
            return Response({"error": "Invalid status"}, status=status.HTTP_400_BAD_REQUEST)
        task.status = new_status
        if new_status == "done":
            task.completed_at = timezone.now()
        else:
            task.completed_at = None
        task.save(update_fields=["status", "completed_at", "updated_at"])
        serializer = TaskSerializer(task)
        return Response(serializer.data)


class DependencyViewSet(viewsets.ModelViewSet):
    queryset = Dependency.objects.select_related("from_task", "to_task").all()
    serializer_class = DependencySerializer
    filterset_fields = ["relation", "from_task", "to_task"]


class StatusUpdateViewSet(viewsets.ModelViewSet):
    queryset = StatusUpdate.objects.select_related("agent", "project", "task").all()
    serializer_class = StatusUpdateSerializer
    filterset_fields = ["agent", "project", "task", "is_blocker"]


class AgentSessionViewSet(viewsets.ModelViewSet):
    queryset = AgentSession.objects.select_related("agent").all()
    serializer_class = AgentSessionSerializer


class DashboardStatsView(APIView):
    """Aggregate stats for the dashboard overview."""

    def get(self, request):
        agents = []
        for agent in Agent.objects.all():
            assigned = Task.objects.filter(assigned_to=agent).exclude(status="done").count()
            done = Task.objects.filter(assigned_to=agent, status="done").count()
            agents.append({
                "id": agent.id,
                "name": agent.name,
                "emoji": agent.emoji,
                "is_active": agent.is_active,
                "last_heartbeat": agent.last_heartbeat,
                "assigned_count": assigned,
                "done_count": done,
                "status": "active" if agent.is_active else "idle",
            })

        projects = []
        for project in Project.objects.select_related("lead", "owner").prefetch_related("tasks").all():
            total = project.tasks.count()
            done = project.tasks.filter(status="done").count()
            projects.append({
                "id": project.id,
                "name": project.name,
                "slug": project.slug,
                "status": project.status,
                "priority": project.priority,
                "progress": project.progress,
                "task_count": total,
                "task_done": done,
                "lead_name": project.lead.name if project.lead else None,
                "lead_emoji": project.lead.emoji if project.lead else None,
            })

        tasks_by_status = dict(
            Task.objects.values_list("status").annotate(count=Count("id"))
        )

        recent_updates = StatusUpdate.objects.select_related("agent", "project")[:20]
        updates_data = []
        for update in recent_updates:
            updates_data.append({
                "id": update.id,
                "agent_name": update.agent.name,
                "agent_emoji": update.agent.emoji,
                "project_name": update.project.name if update.project else None,
                "project_slug": update.project.slug if update.project else None,
                "message": update.message,
                "is_blocker": update.is_blocker,
                "created_at": update.created_at,
            })

        return Response({
            "agents": agents,
            "projects": projects,
            "tasks_by_status": tasks_by_status,
            "recent_updates": updates_data,
            "total_tasks": Task.objects.count(),
            "total_projects": Project.objects.count(),
            "blocked_tasks": Task.objects.filter(status="blocked").count(),
        })


class HeartbeatView(APIView):
    """Agent heartbeat endpoint."""

    def post(self, request):
        serializer = HeartbeatSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        agent_id = serializer.validated_data["agent_id"]
        agent = Agent.objects.get(id=agent_id)
        agent.last_heartbeat = timezone.now()
        agent.save(update_fields=["last_heartbeat", "is_active"])

        message = serializer.validated_data.get("message")
        if message:
            StatusUpdate.objects.create(
                agent=agent,
                project_id=serializer.validated_data.get("project_id"),
                task_id=serializer.validated_data.get("task_id"),
                message=message,
                is_blocker=serializer.validated_data.get("is_blocker", False),
            )

        session_key = serializer.validated_data.get("session_key", "")
        model = serializer.validated_data.get("model", "")
        AgentSession.objects.update_or_create(
            agent=agent,
            session_key=session_key,
            defaults={"model": model, "is_active": True, "last_active": timezone.now()},
        )

        return Response({"status": "ok", "agent": agent.name, "heartbeat_at": agent.last_heartbeat})