"""API serializers for Projects Dashboard."""

from rest_framework import serializers
from projects.models import (
    Agent, Project, ProjectFile, Task, Dependency, StatusUpdate, AgentSession
)


class AgentSerializer(serializers.ModelSerializer):
    task_count = serializers.SerializerMethodField()

    class Meta:
        model = Agent
        fields = "__all__"

    def get_task_count(self, obj):
        return obj.assigned_agent_ref.count() if hasattr(obj, 'assigned_agent_ref') else 0


class ProjectFileSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source="uploaded_by.username", read_only=True, default=None)

    class Meta:
        model = ProjectFile
        fields = ["id", "project", "name", "file", "description", "uploaded_by", "uploaded_by_name",
                   "file_size", "content_type", "created_at"]
        read_only_fields = ["uploaded_by", "file_size", "content_type"]


class ProjectSerializer(serializers.ModelSerializer):
    lead_name = serializers.CharField(source="lead.name", read_only=True, default=None)
    lead_emoji = serializers.CharField(source="lead.emoji", read_only=True, default=None)
    owner_name = serializers.CharField(source="owner.username", read_only=True, default=None)
    task_count = serializers.SerializerMethodField()
    task_done = serializers.SerializerMethodField()
    progress = serializers.IntegerField(read_only=True)
    contributors = serializers.PrimaryKeyRelatedField(
        many=True, read_only=True, default=[]
    )

    class Meta:
        model = Project
        fields = "__all__"

    def get_task_count(self, obj):
        return obj.tasks.count()

    def get_task_done(self, obj):
        return obj.tasks.filter(status="done").count()


class ProjectListSerializer(serializers.ModelSerializer):
    """Lighter serializer for list views."""
    lead_name = serializers.CharField(source="lead.name", read_only=True, default=None)
    lead_emoji = serializers.CharField(source="lead.emoji", read_only=True, default=None)
    owner_name = serializers.CharField(source="owner.username", read_only=True, default=None)
    task_count = serializers.SerializerMethodField()
    task_done = serializers.SerializerMethodField()
    progress = serializers.IntegerField(read_only=True)

    class Meta:
        model = Project
        fields = ["id", "name", "slug", "description", "status", "priority", "progress",
                   "lead", "lead_name", "lead_emoji", "owner", "owner_name",
                   "task_count", "task_done", "url", "github_repo", "production_url",
                   "created_at", "updated_at"]

    def get_task_count(self, obj):
        return obj.tasks.count()

    def get_task_done(self, obj):
        return obj.tasks.filter(status="done").count()


class TaskSerializer(serializers.ModelSerializer):
    assigned_to_name = serializers.CharField(source="assigned_to.name", read_only=True, default=None)
    assigned_to_emoji = serializers.CharField(source="assigned_to.emoji", read_only=True, default=None)
    project_name = serializers.CharField(source="project.name", read_only=True)

    class Meta:
        model = Task
        fields = "__all__"


class DependencySerializer(serializers.ModelSerializer):
    from_task_title = serializers.CharField(source="from_task.title", read_only=True)
    to_task_title = serializers.CharField(source="to_task.title", read_only=True)

    class Meta:
        model = Dependency
        fields = "__all__"


class StatusUpdateSerializer(serializers.ModelSerializer):
    agent_name = serializers.CharField(source="agent.name", read_only=True)
    agent_emoji = serializers.CharField(source="agent.emoji", read_only=True)
    project_name = serializers.CharField(source="project.name", read_only=True, default=None)
    project_slug = serializers.CharField(source="project.slug", read_only=True, default=None)

    class Meta:
        model = StatusUpdate
        fields = ["id", "agent", "agent_name", "agent_emoji", "project", "project_name", "project_slug", "task", "message", "is_blocker", "created_at"]


class AgentSessionSerializer(serializers.ModelSerializer):
    agent_name = serializers.CharField(source="agent.name", read_only=True)

    class Meta:
        model = AgentSession
        fields = "__all__"


class HeartbeatSerializer(serializers.Serializer):
    """Serializer for agent heartbeats."""

    agent_id = serializers.ChoiceField(choices=["flint", "steel", "ember"])
    message = serializers.CharField(required=False, allow_blank=True)
    project_id = serializers.IntegerField(required=False, allow_null=True)
    task_id = serializers.IntegerField(required=False, allow_null=True)
    is_blocker = serializers.BooleanField(required=False, default=False)
    session_key = serializers.CharField(required=False, allow_blank=True)
    model = serializers.CharField(required=False, allow_blank=True)