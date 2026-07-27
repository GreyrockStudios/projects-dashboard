"""
Projects Dashboard — Data Models
Agent coordination: projects, tasks, dependencies, status updates, file uploads
"""

from django.db import models
from django.utils import timezone
from django.conf import settings
from datetime import timedelta


# Valid task status transitions
VALID_STATUS_TRANSITIONS = {
    "backlog": ["todo", "in_progress"],
    "todo": ["in_progress", "backlog"],
    "in_progress": ["review", "blocked", "todo"],
    "review": ["done", "blocked", "in_progress"],
    "blocked": ["todo", "in_progress"],
    "done": ["todo"],  # reopen
}


class Agent(models.Model):
    """An AI agent in the Greyrock swarm (Flint, Steel, Ember)."""

    AGENT_CHOICES = [
        ("flint", "Flint 🪨"),
        ("steel", "Steel 🛠️"),
        ("ember", "Ember 🔥"),
    ]

    id = models.CharField(max_length=20, choices=AGENT_CHOICES, primary_key=True)
    name = models.CharField(max_length=50)
    emoji = models.CharField(max_length=10)
    is_active = models.BooleanField(default=True)
    last_heartbeat = models.DateTimeField(null=True, blank=True)
    last_active = models.DateTimeField(null=True, blank=True, help_text="Last time the agent performed a meaningful action")
    current_task = models.ForeignKey(
        "Task", on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_agent_ref"
    )

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.name} {self.emoji}"

    @property
    def is_online(self):
        """Return True if the agent's last_heartbeat is within the last 10 minutes."""
        if not self.last_heartbeat:
            return False
        cutoff = timezone.now() - timedelta(minutes=10)
        return self.last_heartbeat >= cutoff


class Project(models.Model):
    """A project being tracked across the swarm."""

    STATUS_CHOICES = [
        ("planning", "Planning"),
        ("plan_reviewed", "Plan Reviewed"),
        ("active", "Active"),
        ("on_hold", "On Hold"),
        ("completed", "Completed"),
        ("archived", "Archived"),
    ]

    PRIORITY_CHOICES = [
        ("low", "Low"),
        ("medium", "Medium"),
        ("high", "High"),
        ("critical", "Critical"),
    ]

    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=200, unique=True)
    description = models.TextField(blank=True, default="")
    plan = models.TextField(blank=True, default="", help_text="Complete project plan in markdown — what the project is, why it matters, success criteria, scope, approach")
    plan_reviewed = models.BooleanField(default=False)
    plan_reviewed_by = models.ForeignKey(Agent, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_projects")
    plan_reviewed_at = models.DateTimeField(null=True, blank=True)
    assigned_agents = models.ManyToManyField(Agent, blank=True, related_name="assigned_projects", help_text="Agents currently working on this project")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="planning")
    priority = models.CharField(max_length=20, choices=PRIORITY_CHOICES, default="medium")
    url = models.URLField(blank=True, default="", help_text="Project URL")
    github_repo = models.URLField(blank=True, default="", help_text="GitHub repository URL")
    production_url = models.URLField(blank=True, default="", help_text="Production URL")
    notes = models.TextField(blank=True, default="")
    lead = models.ForeignKey(Agent, on_delete=models.SET_NULL, null=True, blank=True, related_name="led_projects")
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="owned_projects"
    )
    contributors = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="contributed_projects")
    parent = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="subprojects")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    due_date = models.DateField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-priority", "-updated_at"]

    def __str__(self):
        return self.name

    @property
    def progress(self):
        """Calculate progress based on completed tasks."""
        tasks = self.tasks.all()
        total = tasks.count()
        if total == 0:
            return 0
        done = tasks.filter(status="done").count()
        return int((done / total) * 100)


class ProjectFile(models.Model):
    """Files attached to a project (plans, documents, screenshots)."""

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="files")
    name = models.CharField(max_length=255)
    file = models.FileField(upload_to="project_files/%Y/%m/")
    description = models.TextField(blank=True, default="")
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    file_size = models.PositiveIntegerField(default=0)
    content_type = models.CharField(max_length=100, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.project.name}: {self.name}"


class Task(models.Model):
    """A task within a project, assigned to one or more agents."""

    STATUS_CHOICES = [
        ("backlog", "Backlog"),
        ("todo", "To Do"),
        ("in_progress", "In Progress"),
        ("blocked", "Blocked"),
        ("review", "In Review"),
        ("done", "Done"),
    ]

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="tasks")
    title = models.CharField(max_length=300)
    description = models.TextField(blank=True, default="")
    plan = models.TextField(blank=True, default="", help_text="Detailed task plan in markdown — what needs to be done, acceptance criteria, technical approach")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="backlog")
    assigned_to = models.ForeignKey(Agent, on_delete=models.SET_NULL, null=True, blank=True, related_name="primary_tasks", help_text="Primary owner of this task")
    assigned_agents = models.ManyToManyField(Agent, blank=True, related_name="task_assignments", help_text="All agents working on this task")
    parent_task = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True, related_name="subtasks")
    blocked_by = models.ManyToManyField("self", blank=True, symmetrical=False, related_name="blocking", help_text="Tasks that must complete before this task can start")
    sort_order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    due_date = models.DateField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["project", "sort_order", "status"]

    def __str__(self):
        return f"{self.project.name}: {self.title}"

    def validate_status_transition(self, new_status):
        """Validate that transitioning from current status to new_status is allowed.
        Raises ValueError if the transition is invalid.
        Returns True if valid.
        """
        if new_status not in dict(self.STATUS_CHOICES):
            raise ValueError(f"Invalid status: {new_status}")

        current = self.status
        if current == new_status:
            return True  # no-op is fine

        allowed = VALID_STATUS_TRANSITIONS.get(current, [])
        if new_status not in allowed:
            raise ValueError(
                f"Invalid transition: cannot move task from '{current}' to '{new_status}'. "
                f"Allowed transitions from '{current}': {allowed}"
            )
        return True


class Dependency(models.Model):
    """A dependency between tasks."""

    BLOCKING_CHOICES = [
        ("blocks", "Blocks"),
        ("blocked_by", "Blocked By"),
        ("related", "Related"),
    ]

    from_task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="dependencies_out")
    to_task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="dependencies_in")
    relation = models.CharField(max_length=20, choices=BLOCKING_CHOICES, default="blocks")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("from_task", "to_task", "relation")

    def __str__(self):
        return f"{self.from_task.title} {self.relation} {self.to_task.title}"


class StatusUpdate(models.Model):
    """An agent status update (heartbeats, progress, blockers)."""

    agent = models.ForeignKey(Agent, on_delete=models.CASCADE, related_name="status_updates")
    project = models.ForeignKey(Project, on_delete=models.CASCADE, null=True, blank=True, related_name="status_updates")
    task = models.ForeignKey(Task, on_delete=models.CASCADE, null=True, blank=True, related_name="status_updates")
    message = models.TextField()
    is_blocker = models.BooleanField(default=False)
    update_type = models.CharField(max_length=30, blank=True, default="", help_text="Type of update: agent_toggle, task_claimed, task_blocked, plan_approved, task_completed, status_change")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.agent.name}: {self.message[:80]}"


class AgentSession(models.Model):
    """Track active agent sessions for the dashboard."""

    agent = models.ForeignKey(Agent, on_delete=models.CASCADE, related_name="sessions")
    session_key = models.CharField(max_length=200, blank=True)
    model = models.CharField(max_length=100, blank=True)
    started_at = models.DateTimeField(auto_now_add=True)
    last_active = models.DateTimeField(auto_now=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-last_active"]

    def __str__(self):
        return f"{self.agent.name} session ({self.model})"

class ReviewNote(models.Model):
    """Jay's review notes — captured after testing, prompting subplans + tasks."""
    KIND_CHOICES = [
        ("bug", "Bug"),
        ("change", "Change Request"),
        ("feature", "New Feature"),
        ("question", "Question"),
        ("completion", "Completion Note"),
        ("cold_review", "Cold-Start Review"),
    ]
    STATUS_CHOICES = [
        ("open", "Open"),
        ("acknowledged", "Acknowledged"),
        ("in_progress", "In Progress"),
        ("resolved", "Resolved"),
        ("wontfix", "Won\'t Fix"),
    ]

    project = models.ForeignKey(
        "Project",
        on_delete=models.CASCADE,
        related_name="review_notes",
    )
    task = models.ForeignKey(
        "Task",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="review_notes",
    )

    kind = models.CharField(max_length=20, choices=KIND_CHOICES, default="bug")
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="open")

    # Suggested action — drives the auto-task creation flow
    suggested_action = models.TextField(
        blank=True,
        help_text="Markdown. Agent uses this as a prompt for plan generation if a task is created.",
    )
    auto_task_title = models.CharField(max_length=200, blank=True)
    auto_task_created = models.ForeignKey(
        "Task",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="origin_review_note",
    )

    created_by = models.ForeignKey(
        "Agent",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="authored_review_notes",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"[{self.kind}] {self.title}"
