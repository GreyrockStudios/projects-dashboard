"""API serializers for Projects Dashboard."""

from rest_framework import serializers
from projects.models import (
    Project, Task, Agent, StatusUpdate, ProjectFile, ReviewNote, Dependency, AgentSession,
)


class AgentSerializer(serializers.ModelSerializer):
    task_count = serializers.SerializerMethodField()
    primary_task_count = serializers.SerializerMethodField()
    in_progress_count = serializers.SerializerMethodField()
    is_online = serializers.BooleanField(read_only=True)
    task_summary = serializers.SerializerMethodField()

    class Meta:
        model = Agent
        fields = ["id", "name", "emoji", "is_active", "is_online", "last_heartbeat",
                   "last_active", "current_task", "task_count", "primary_task_count",
                   "in_progress_count", "task_summary"]

    def get_task_count(self, obj):
        return obj.task_assignments.count()

    def get_primary_task_count(self, obj):
        return obj.primary_tasks.count()

    def get_in_progress_count(self, obj):
        return obj.task_assignments.filter(status="in_progress").count()

    def get_task_summary(self, obj):
        tasks = obj.task_assignments.all()
        return {
            "in_progress": sum(1 for t in tasks if t.status == "in_progress"),
            "todo": sum(1 for t in tasks if t.status == "todo"),
            "blocked": sum(1 for t in tasks if t.status == "blocked"),
            "review": sum(1 for t in tasks if t.status == "review"),
            "backlog": sum(1 for t in tasks if t.status == "backlog"),
            "done": sum(1 for t in tasks if t.status == "done"),
        }


class AgentStatusSerializer(serializers.Serializer):
    """Detailed agent status for the /api/agents/{id}/status/ endpoint."""
    id = serializers.CharField()
    name = serializers.CharField()
    emoji = serializers.CharField()
    is_active = serializers.BooleanField()
    is_online = serializers.BooleanField()
    last_heartbeat = serializers.DateTimeField()
    last_active = serializers.DateTimeField()
    current_task = serializers.IntegerField(allow_null=True)
    current_task_title = serializers.CharField(allow_null=True)
    task_summary = serializers.DictField()


class ProjectFileSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source="uploaded_by.username", read_only=True, default=None)
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = ProjectFile
        fields = ["id", "project", "name", "file", "file_url", "description", "uploaded_by",
                   "uploaded_by_name", "file_size", "content_type", "created_at"]
        read_only_fields = ["uploaded_by", "file_size", "content_type"]

    def get_file_url(self, obj):
        if obj.file:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.file.url)
            return obj.file.url
        return None


class TaskSerializer(serializers.ModelSerializer):
    assigned_to_name = serializers.CharField(source="assigned_to.name", read_only=True, default=None)
    assigned_to_emoji = serializers.CharField(source="assigned_to.emoji", read_only=True, default=None)
    project_name = serializers.CharField(source="project.name", read_only=True)
    project_slug = serializers.CharField(source="project.slug", read_only=True)
    assigned_agents_detail = AgentSerializer(source="assigned_agents", many=True, read_only=True)
    blocked_by_detail = serializers.SerializerMethodField()
    has_plan = serializers.SerializerMethodField()
    is_blocked = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = ["id", "project", "project_name", "project_slug", "parent_task", "title",
                   "description", "plan", "has_plan", "status", "due_date", "sort_order",
                   "assigned_to", "assigned_to_name", "assigned_to_emoji",
                   "assigned_agents", "assigned_agents_detail",
                   "blocked_by", "blocked_by_detail", "is_blocked",
                   "created_at", "updated_at", "completed_at"]
        read_only_fields = ["completed_at"]

    def get_blocked_by_detail(self, obj):
        return [{"id": t.id, "title": t.title, "status": t.status}
                for t in obj.blocked_by.all()]

    def get_has_plan(self, obj):
        return bool(obj.plan and obj.plan.strip())

    def get_is_blocked(self, obj):
        blockers = obj.blocked_by.all()
        if not blockers.exists():
            return False
        return blockers.exclude(status="done").exists()

    def validate_status(self, value):
        """Validate task status transitions on update."""
        if self.instance and hasattr(self.instance, 'status'):
            try:
                self.instance.validate_status_transition(value)
            except ValueError as e:
                raise serializers.ValidationError(str(e))
        return value

    def update(self, instance, validated_data):
        """Override update to validate status transitions."""
        new_status = validated_data.get('status')
        if new_status is not None and new_status != instance.status:
            instance.validate_status_transition(new_status)
        return super().update(instance, validated_data)


class ProjectSerializer(serializers.ModelSerializer):
    lead_name = serializers.CharField(source="lead.name", read_only=True, default=None)
    lead_emoji = serializers.CharField(source="lead.emoji", read_only=True, default=None)
    owner_name = serializers.CharField(source="owner.username", read_only=True, default=None)
    task_count = serializers.SerializerMethodField()
    task_done = serializers.SerializerMethodField()
    progress = serializers.IntegerField(read_only=True)
    contributors = serializers.PrimaryKeyRelatedField(many=True, read_only=True, default=[])
    files = ProjectFileSerializer(many=True, read_only=True)
    plan_reviewed_by_name = serializers.CharField(source="plan_reviewed_by.name", read_only=True, default=None)
    plan_reviewed_by_emoji = serializers.CharField(source="plan_reviewed_by.emoji", read_only=True, default=None)
    assigned_agents_detail = AgentSerializer(source="assigned_agents", many=True, read_only=True)
    has_plan = serializers.SerializerMethodField()
    tasks_needing_plans = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = "__all__"

    def get_task_count(self, obj):
        return obj.tasks.count()

    def get_task_done(self, obj):
        return obj.tasks.filter(status="done").count()

    def get_has_plan(self, obj):
        return bool(obj.plan and obj.plan.strip())

    def get_tasks_needing_plans(self, obj):
        return obj.tasks.exclude(plan__regex=r"\S+").count()


class ProjectListSerializer(serializers.ModelSerializer):
    """Lighter serializer for list views."""
    lead_name = serializers.CharField(source="lead.name", read_only=True, default=None)
    lead_emoji = serializers.CharField(source="lead.emoji", read_only=True, default=None)
    owner_name = serializers.CharField(source="owner.username", read_only=True, default=None)
    task_count = serializers.SerializerMethodField()
    task_done = serializers.SerializerMethodField()
    progress = serializers.IntegerField(read_only=True)
    plan_reviewed_by_name = serializers.CharField(source="plan_reviewed_by.name", read_only=True, default=None)
    plan_reviewed_by_emoji = serializers.CharField(source="plan_reviewed_by.emoji", read_only=True, default=None)
    assigned_agents_detail = AgentSerializer(source="assigned_agents", many=True, read_only=True)
    has_plan = serializers.SerializerMethodField()
    tasks_needing_plans = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = ["id", "name", "slug", "description", "status", "priority", "progress",
                   "lead", "lead_name", "lead_emoji", "owner", "owner_name",
                   "task_count", "task_done", "url", "github_repo", "production_url",
                   "plan", "has_plan", "plan_reviewed", "plan_reviewed_by",
                   "plan_reviewed_by_name", "plan_reviewed_by_emoji",
                   "plan_reviewed_at", "assigned_agents", "assigned_agents_detail",
                   "tasks_needing_plans",
                   "created_at", "updated_at"]

    def get_task_count(self, obj):
        return obj.tasks.count()

    def get_task_done(self, obj):
        return obj.tasks.filter(status="done").count()

    def get_has_plan(self, obj):
        return bool(obj.plan and obj.plan.strip())

    def get_tasks_needing_plans(self, obj):
        return obj.tasks.exclude(plan__regex=r"\S+").count()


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
        fields = ["id", "agent", "agent_name", "agent_emoji", "project", "project_name", "project_slug", "task", "message", "update_type", "is_blocker", "created_at"]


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


class GeneratePlanSerializer(serializers.Serializer):
    """Serializer for plan generation requests."""
    prompt = serializers.CharField(required=False, allow_blank=True,
                                    help_text="Optional context to guide plan generation")

class ReviewNoteSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source="project.name", read_only=True)
    project_slug = serializers.CharField(source="project.slug", read_only=True)
    task_title = serializers.CharField(source="task.title", read_only=True)
    created_by_name = serializers.SerializerMethodField()
    created_by_emoji = serializers.SerializerMethodField()
    auto_task_id = serializers.IntegerField(source="auto_task_created.id", read_only=True)

    class Meta:
        model = ReviewNote
        fields = [
            "id", "project", "project_name", "project_slug",
            "task", "task_title",
            "kind", "title", "body", "status",
            "suggested_action", "auto_task_title", "auto_task_created", "auto_task_id",
            "created_by", "created_by_name", "created_by_emoji",
            "created_at", "updated_at", "resolved_at",
        ]
        read_only_fields = [
            "created_by", "created_at", "updated_at", "resolved_at",
            "auto_task_created", "auto_task_id",
        ]

    def get_created_by_name(self, obj):
        return obj.created_by.name if obj.created_by else None

    def get_created_by_emoji(self, obj):
        return obj.created_by.emoji if obj.created_by else None
