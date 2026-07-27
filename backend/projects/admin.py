"""Admin config for Projects Dashboard."""

from django.contrib import admin
from projects.models import Agent, Project, ProjectFile, Task, Dependency, StatusUpdate, AgentSession, ReviewNote


@admin.register(Agent)
class AgentAdmin(admin.ModelAdmin):
    list_display = ["id", "name", "emoji", "is_active", "is_online", "last_heartbeat", "last_active"]
    list_editable = ["is_active"]
    readonly_fields = ["is_online"]


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ["name", "status", "priority", "lead", "created_at", "updated_at"]
    list_filter = ["status", "priority"]
    search_fields = ["name", "description"]


@admin.register(ProjectFile)
class ProjectFileAdmin(admin.ModelAdmin):
    list_display = ["name", "project", "file_size", "content_type", "created_at"]
    list_filter = ["project"]


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ["title", "project", "status", "assigned_to", "due_date"]
    list_filter = ["status", "project"]
    search_fields = ["title", "description"]


@admin.register(Dependency)
class DependencyAdmin(admin.ModelAdmin):
    list_display = ["from_task", "relation", "to_task", "created_at"]


@admin.register(StatusUpdate)
class StatusUpdateAdmin(admin.ModelAdmin):
    list_display = ["agent", "project", "is_blocker", "created_at"]
    list_filter = ["agent", "is_blocker"]


@admin.register(AgentSession)
class AgentSessionAdmin(admin.ModelAdmin):
    list_display = ["agent", "model", "is_active", "last_active"]
    list_filter = ["agent", "is_active"]


@admin.register(ReviewNote)
class ReviewNoteAdmin(admin.ModelAdmin):
    list_display = ["title", "kind", "status", "project", "created_at"]
    list_filter = ["kind", "status", "project"]
    search_fields = ["title", "body"]
