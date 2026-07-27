"""API views for Projects Dashboard."""

from rest_framework import viewsets, status, generics, parsers
from rest_framework.permissions import AllowAny
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from django.utils import timezone
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.conf import settings
from django.core.cache import cache
import logging
import os
import requests as http_requests

from projects.models import (
    Agent, Project, ProjectFile, Task, Dependency, StatusUpdate, AgentSession, ReviewNote,)
from api.serializers import (
    AgentSerializer,
    AgentStatusSerializer,
    ProjectSerializer,
    ProjectListSerializer,
    ProjectFileSerializer,
    TaskSerializer,
    DependencySerializer,
    StatusUpdateSerializer,
    AgentSessionSerializer,
    HeartbeatSerializer,
    GeneratePlanSerializer,
    ReviewNoteSerializer,
)

logger = logging.getLogger(__name__)


def call_llm_for_plan(prompt: str, system: str = "", model: str = None, max_tokens: int = 1500) -> str:
    """Call the configured LLM to generate a plan.
    Falls back gracefully if LLM is unavailable."""
    try:
        import requests
        provider = (model or os.environ.get("PLAN_LLM_MODEL") or "ollama-cloud-2/glm-5.1:cloud")
        api_key = (
            os.environ.get("OLLAMA_CLOUD_API_KEY")
            or os.environ.get("OLLAMA_API_KEY")
            or os.environ.get("OPENAI_API_KEY")
            or ""
        )
        if not api_key:
            return _local_template_plan(prompt, system)

        # Try ollama cloud API
        if "ollama" in provider or "ollama-cloud" in provider:
            url = "https://ollama.com/v1/chat/completions"
            headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
            payload = {
                "model": provider.split("/", 1)[1] if "/" in provider else provider,
                "messages": [
                    {"role": "system", "content": system or "You are a senior engineer writing clear, actionable plans."},
                    {"role": "user", "content": prompt},
                ],
                "max_tokens": max_tokens,
                "temperature": 0.4,
            }
            r = requests.post(url, json=payload, headers=headers, timeout=60)
            if r.status_code == 200:
                data = r.json()
                return data.get("choices", [{}])[0].get("message", {}).get("content", "").strip()
            logger.warning("LLM call failed %s: %s", r.status_code, r.text[:200])
        return _local_template_plan(prompt, system)
    except Exception as e:
        logger.warning("LLM call error: %s", e)
        return _local_template_plan(prompt, system)


def _local_template_plan(prompt: str, system: str) -> str:
    """Fallback template plan when LLM unavailable."""
    return (
        "## Plan\n\n"
        "_Plan generation unavailable — LLM not configured. Edit this manually._\n\n"
        "### Objectives\n- \n\n"
        "### Approach\n- \n\n"
        "### Acceptance Criteria\n- \n\n"
        "### Risks / Blockers\n- \n"
    )


def _fetch_github_repo_info(github_repo_url):
    """Fetch repository info from the GitHub API.
    Returns a dict with open_pr_count, last_commit_date, last_commit_message,
    default_branch, stars_count. Caches for 15 minutes.
    """
    if not github_repo_url:
        return None

    cache_key = f"github_repo_{github_repo_url}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    # Parse owner/repo from URL
    # Supports https://github.com/owner/repo and https://github.com/owner/repo.git
    try:
        parts = github_repo_url.rstrip("/").rstrip(".git").split("github.com/")
        if len(parts) < 2:
            return None
        owner_repo = parts[1].strip("/")
        if not owner_repo or "/" not in owner_repo:
            return None
    except (IndexError, ValueError):
        return None

    token = os.environ.get("GITHUB_TOKEN", "")
    headers = {"Accept": "application/vnd.github+json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    result = {
        "open_pr_count": None,
        "last_commit_date": None,
        "last_commit_message": None,
        "default_branch": None,
        "stars_count": None,
    }

    try:
        # Repo info
        repo_resp = http_requests.get(
            f"https://api.github.com/repos/{owner_repo}",
            headers=headers, timeout=10,
        )
        if repo_resp.status_code == 200:
            repo_data = repo_resp.json()
            result["default_branch"] = repo_data.get("default_branch")
            result["stars_count"] = repo_data.get("stargazers_count")

        # Open PRs
        prs_resp = http_requests.get(
            f"https://api.github.com/repos/{owner_repo}/pulls?state=open&per_page=1",
            headers=headers, timeout=10,
        )
        if prs_resp.status_code == 200:
            # Use the Link header to get total count, or just count results
            link_header = prs_resp.headers.get("Link", "")
            if "rel=\"last\"" in link_header:
                # Parse last page number from Link header
                import re
                last_page_match = re.search(r'page=(\d+)>; rel="last"', link_header)
                if last_page_match:
                    result["open_pr_count"] = int(last_page_match.group(1))
                else:
                    result["open_pr_count"] = len(prs_resp.json())
            else:
                result["open_pr_count"] = len(prs_resp.json())

        # Last commit
        commits_resp = http_requests.get(
            f"https://api.github.com/repos/{owner_repo}/commits?per_page=1",
            headers=headers, timeout=10,
        )
        if commits_resp.status_code == 200:
            commits_data = commits_resp.json()
            if commits_data:
                commit = commits_data[0]
                result["last_commit_date"] = commit.get("commit", {}).get("committer", {}).get("date")
                result["last_commit_message"] = commit.get("commit", {}).get("message", "").split("\n")[0]

    except (http_requests.RequestException, KeyError, ValueError) as e:
        logger.warning("GitHub API error for %s: %s", owner_repo, e)

    # Cache for 15 minutes
    cache.set(cache_key, result, 900)
    return result


class AgentViewSet(viewsets.ModelViewSet):
    permission_classes = [AllowAny]
    queryset = Agent.objects.all()
    serializer_class = AgentSerializer

    @action(detail=True, methods=["get"], permission_classes=[AllowAny])
    def status(self, request, pk=None):
        """Get detailed agent status including is_online, last_active, current task."""
        agent = self.get_object()
        current_task = agent.current_task
        task_data = None
        task_summary = {}

        # Build task summary from assigned tasks
        tasks = agent.task_assignments.all()
        task_summary = {
            "in_progress": sum(1 for t in tasks if t.status == "in_progress"),
            "todo": sum(1 for t in tasks if t.status == "todo"),
            "blocked": sum(1 for t in tasks if t.status == "blocked"),
            "review": sum(1 for t in tasks if t.status == "review"),
            "backlog": sum(1 for t in tasks if t.status == "backlog"),
            "done": sum(1 for t in tasks if t.status == "done"),
        }

        if current_task:
            task_data = {
                "id": current_task.id,
                "title": current_task.title,
                "status": current_task.status,
                "project": current_task.project.name,
                "project_slug": current_task.project.slug,
            }

        return Response({
            "id": agent.id,
            "name": agent.name,
            "emoji": agent.emoji,
            "is_active": agent.is_active,
            "is_online": agent.is_online,
            "last_heartbeat": agent.last_heartbeat,
            "last_active": agent.last_active,
            "current_task": current_task.id if current_task else None,
            "current_task_title": current_task.title if current_task else None,
            "current_task_detail": task_data,
            "task_summary": task_summary,
        })


class ProjectViewSet(viewsets.ModelViewSet):
    permission_classes = [AllowAny]
    lookup_field = 'slug'
    queryset = Project.objects.select_related("lead", "owner").prefetch_related(
        "tasks", "files", "assigned_agents"
    ).all()
    filterset_fields = ["status", "priority", "lead"]
    search_fields = ["name", "description"]

    def get_serializer_class(self):
        if self.action == "list":
            return ProjectListSerializer
        return ProjectSerializer

    @action(detail=True, methods=["get"], permission_classes=[AllowAny])
    def github(self, request, slug=None):
        """Fetch GitHub repo info for this project.
        Returns open PR count, last commit, default branch, stars count.
        Cached for 15 minutes.
        """
        project = self.get_object()
        if not project.github_repo:
            return Response({"error": "No GitHub repo configured for this project"}, status=status.HTTP_404_NOT_FOUND)

        info = _fetch_github_repo_info(project.github_repo)
        if info is None:
            return Response({"error": "Could not fetch GitHub repo info"}, status=status.HTTP_502_BAD_GATEWAY)

        return Response({
            "project": project.slug,
            "github_repo": project.github_repo,
            "open_pr_count": info.get("open_pr_count"),
            "last_commit_date": info.get("last_commit_date"),
            "last_commit_message": info.get("last_commit_message"),
            "default_branch": info.get("default_branch"),
            "stars_count": info.get("stars_count"),
        })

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
        serializer = ProjectFileSerializer(files, many=True, context={"request": request})
        return Response(serializer.data)

    @action(detail=True, methods=["post"], permission_classes=[AllowAny])
    def generate_plan(self, request, slug=None):
        """Auto-generate the project plan using the LLM."""
        project = self.get_object()
        serializer = GeneratePlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        extra_context = serializer.validated_data.get("prompt", "")

        sys_prompt = (
            "You are a senior engineer writing a clear, actionable project plan in markdown. "
            "Use headings, bullet points, and code fences where useful. "
            "Be concrete. Include objectives, approach, success criteria, scope boundaries, risks."
        )
        user_prompt = (
            f"Write a complete project plan for the following project.\n\n"
            f"**Project name:** {project.name}\n"
            f"**Priority:** {project.priority}\n"
            f"**GitHub repo:** {project.github_repo or 'N/A'}\n"
            f"**Production URL:** {project.production_url or 'N/A'}\n"
            f"**Existing description:** {project.description or 'N/A'}\n"
            f"**Notes:** {project.notes or 'N/A'}\n"
        )
        if extra_context:
            user_prompt += f"\n**Additional context:** {extra_context}\n"

        plan = call_llm_for_plan(user_prompt, sys_prompt)
        project.plan = plan
        project.save(update_fields=["plan", "updated_at"])
        return Response({"plan": plan, "project": ProjectSerializer(project, context={"request": request}).data})

    @action(detail=True, methods=["post"], permission_classes=[AllowAny])
    def review_plan(self, request, slug=None):
        """Mark the project plan as reviewed by an agent."""
        project = self.get_object()
        agent_id = request.data.get("agent_id")
        if not agent_id:
            return Response({"error": "agent_id required"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            agent = Agent.objects.get(id=agent_id)
        except Agent.DoesNotExist:
            return Response({"error": "agent not found"}, status=status.HTTP_404_NOT_FOUND)

        if not project.plan or not project.plan.strip():
            return Response({"error": "project has no plan to review"}, status=status.HTTP_400_BAD_REQUEST)

        project.plan_reviewed = True
        project.plan_reviewed_by = agent
        project.plan_reviewed_at = timezone.now()
        if project.status == "planning":
            project.status = "plan_reviewed"
        project.save(update_fields=["plan_reviewed", "plan_reviewed_by", "plan_reviewed_at", "status", "updated_at"])
        StatusUpdate.objects.create(
            agent=agent,
            project=project,
            message=f"Reviewed and approved the plan for {project.name}",
        )
        return Response(ProjectSerializer(project, context={"request": request}).data)

    @action(detail=True, methods=["post"], permission_classes=[AllowAny])
    def assign_agents(self, request, slug=None):
        """Set which agents are assigned to work on this project."""
        project = self.get_object()
        agent_ids = request.data.get("agent_ids", [])
        agents = Agent.objects.filter(id__in=agent_ids)
        project.assigned_agents.set(agents)
        project.save(update_fields=["updated_at"])
        return Response(ProjectSerializer(project, context={"request": request}).data)


class TaskViewSet(viewsets.ModelViewSet):
    permission_classes = [AllowAny]
    queryset = Task.objects.select_related(
        "project", "assigned_to", "parent_task"
    ).prefetch_related("assigned_agents", "blocked_by").all()
    serializer_class = TaskSerializer
    filterset_fields = ["status", "project", "assigned_to", "assigned_agents"]
    search_fields = ["title", "description", "plan"]

    def perform_create(self, serializer):
        # Default new tasks to backlog status
        if not serializer.validated_data.get("status"):
            serializer.validated_data["status"] = "backlog"
        serializer.save()

    @action(detail=True, methods=["patch"], permission_classes=[AllowAny])
    def move(self, request, pk=None):
        """Move a task to a new status (for Kanban drag-drop)."""
        task = self.get_object()
        new_status = request.data.get("status")
        if new_status not in dict(Task.STATUS_CHOICES).keys():
            return Response({"error": "Invalid status"}, status=status.HTTP_400_BAD_REQUEST)

        # Validate status transition
        try:
            task.validate_status_transition(new_status)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        # Enforce plan requirement for moving into todo
        if new_status in ("todo", "in_progress") and not (task.plan and task.plan.strip()):
            return Response(
                {"error": "Task needs a plan before it can move to To Do or In Progress. Generate or write a plan first."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Enforce blocker requirement: can't move to in_progress if blocked
        if new_status == "in_progress":
            blockers = task.blocked_by.exclude(status="done")
            if blockers.exists():
                blocker_titles = ", ".join(b.title for b in blockers[:3])
                return Response(
                    {"error": f"Task is blocked by: {blocker_titles}. Complete blockers first."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        task.status = new_status
        # Gate 6: completion note required to move to done
        if new_status == "done":
            note_id = request.data.get("completion_note_id")
            existing = None
            if not note_id:
                # Check if a completion note already exists for this task
                existing = ReviewNote.objects.filter(
                    task=task, kind="completion", status__in=["open", "acknowledged", "in_progress"]
                ).first()
                if not existing:
                    return Response(
                        {"error": "Cannot mark task done without a completion note. Create one via POST /api/review-notes/ with kind=completion."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            task.completed_at = timezone.now()
            StatusUpdate.objects.create(
                agent=task.assigned_to,
                project=task.project,
                task=task,
                message=f"✅ Task completed: {task.title}",
            )
        else:
            task.completed_at = None
        task.save(update_fields=["status", "completed_at", "updated_at"])
        serializer = TaskSerializer(task)
        return Response(serializer.data)

    @action(detail=True, methods=["post"], permission_classes=[AllowAny])
    def claim(self, request, pk=None):
        """Atomic claim — only one agent per task. See agent-task-protocol."""
        with transaction.atomic():
            task = Task.objects.select_for_update().get(pk=pk)

            # Gate 1: task must be in todo status
            if task.status != "todo":
                return Response(
                    {"error": f"Task is in '{task.status}' status, cannot claim. Only 'todo' tasks are claimable."},
                    status=status.HTTP_409_CONFLICT,
                )

            # Gate 2: not already claimed
            if task.assigned_to_id:
                return Response(
                    {"error": f"Task already claimed by {task.assigned_to.name if task.assigned_to else 'an agent'}. One agent per task."},
                    status=status.HTTP_409_CONFLICT,
                )

            # Gate 3: must have a plan
            if not (task.plan and task.plan.strip()):
                return Response(
                    {"error": "Task needs a plan before it can be claimed. Generate one first via POST /api/tasks/{id}/generate_plan/."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Gate 4: no unresolved blockers
            blockers = task.blocked_by.exclude(status="done")
            if blockers.exists():
                blocker_titles = ", ".join(b.title for b in blockers[:3])
                return Response(
                    {"error": f"Task is blocked by: {blocker_titles}. Complete blockers first."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Identify the agent
            agent_id = request.data.get("agent_id")
            if not agent_id:
                return Response({"error": "agent_id required"}, status=status.HTTP_400_BAD_REQUEST)
            try:
                agent = Agent.objects.get(id=agent_id)
            except Agent.DoesNotExist:
                return Response({"error": f"Agent '{agent_id}' not found"}, status=status.HTTP_404_NOT_FOUND)

            # Gate 5: agent must be active
            if not agent.is_active:
                StatusUpdate.objects.create(
                    agent=agent,
                    project=task.project,
                    task=task,
                    message=f"🚫 Claim rejected — {agent.name} is OFF. Turn it on first.",
                )
                return Response(
                    {"error": f"{agent.name} is OFF (is_active=False). Turn it on before claiming tasks."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            # Atomic transition: assign + flip status
            task.assigned_to = agent
            task.status = "in_progress"
            task.save(update_fields=["assigned_to", "status", "updated_at"])

            StatusUpdate.objects.create(
                agent=agent,
                project=task.project,
                task=task,
                message=f"🎯 Claimed task #{task.id}: {task.title}",
            )

            return Response(TaskSerializer(task).data)

    @action(detail=True, methods=["post"], permission_classes=[AllowAny])
    def cold_start_review(self, request, pk=None):
        """Log a cold-start review (or skip) before starting work on a task."""
        task = self.get_object()
        skipped = request.data.get("skipped", [])
        notes = request.data.get("notes", "")
        agent_id = request.data.get("agent_id")
        agent = Agent.objects.filter(id=agent_id).first() if agent_id else None

        StatusUpdate.objects.create(
            agent=agent,
            project=task.project,
            task=task,
            message=f"📖 Cold-start review: {'skipped ' + str(skipped) if skipped else 'complete'}. {notes}",
        )

        return Response({"ok": True, "skipped": skipped})

    @action(detail=True, methods=["post"], permission_classes=[AllowAny])
    def generate_plan(self, request, pk=None):
        """Auto-generate the task plan using the LLM."""
        task = self.get_object()
        serializer = GeneratePlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        extra_context = serializer.validated_data.get("prompt", "")

        # Gather context: project plan + sibling tasks
        project_plan = task.project.plan or "(no project plan yet)"
        sibling_tasks = "\n".join(
            f"- [{t.status}] {t.title}: {t.description[:200]}"
            for t in task.project.tasks.exclude(id=task.id)
        )

        sys_prompt = (
            "You are a senior engineer writing a precise, actionable task plan in markdown. "
            "The plan must be enough that another engineer can pick it up and execute it without further questions. "
            "Include: scope, technical approach, files to touch, acceptance criteria, test plan."
        )
        user_prompt = (
            f"Write a complete task plan for the following task.\n\n"
            f"**Project:** {task.project.name}\n"
            f"**Project plan (for context):**\n{project_plan}\n\n"
            f"**Task title:** {task.title}\n"
            f"**Task description:** {task.description or 'N/A'}\n"
            f"**Other tasks in this project:**\n{sibling_tasks or '(none)'}\n"
        )
        if extra_context:
            user_prompt += f"\n**Additional context:** {extra_context}\n"

        plan = call_llm_for_plan(user_prompt, sys_prompt)
        task.plan = plan
        task.save(update_fields=["plan", "updated_at"])
        return Response({"plan": plan, "task": TaskSerializer(task).data})


class DependencyViewSet(viewsets.ModelViewSet):
    permission_classes = [AllowAny]
    queryset = Dependency.objects.select_related("from_task", "to_task").all()
    serializer_class = DependencySerializer
    filterset_fields = ["relation", "from_task", "to_task"]


class StatusUpdateViewSet(viewsets.ModelViewSet):
    permission_classes = [AllowAny]
    queryset = StatusUpdate.objects.select_related("agent", "project", "task").all()
    serializer_class = StatusUpdateSerializer
    filterset_fields = ["agent", "project", "task", "is_blocker"]


class AgentSessionViewSet(viewsets.ModelViewSet):
    permission_classes = [AllowAny]
    queryset = AgentSession.objects.select_related("agent").all()
    serializer_class = AgentSessionSerializer


class DashboardStatsView(APIView):
    """Aggregate stats for the dashboard overview."""

    def get(self, request):
        agents_data = []
        for agent in Agent.objects.all():
            in_progress = Task.objects.filter(assigned_agents=agent, status="in_progress").count()
            todo = Task.objects.filter(assigned_agents=agent, status="todo").count()
            blocked = Task.objects.filter(assigned_agents=agent, status="blocked").count()
            done = Task.objects.filter(assigned_agents=agent, status="done").count()
            agents_data.append({
                "id": agent.id,
                "name": agent.name,
                "emoji": agent.emoji,
                "is_active": agent.is_active,
                "is_online": agent.is_online,
                "last_heartbeat": agent.last_heartbeat,
                "last_active": agent.last_active,
                "in_progress": in_progress,
                "todo": todo,
                "blocked": blocked,
                "done": done,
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
                "has_plan": bool(project.plan and project.plan.strip()),
                "plan_reviewed": project.plan_reviewed,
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
            "agents": agents_data,
            "projects": projects,
            "tasks_by_status": tasks_by_status,
            "recent_updates": updates_data,
            "total_tasks": Task.objects.count(),
            "total_projects": Project.objects.count(),
            "blocked_tasks": Task.objects.filter(status="blocked").count(),
            "projects_needing_plans": Project.objects.filter(plan="").count(),
            "tasks_needing_plans": Task.objects.filter(plan="").count(),
        })


class AgentAssignmentsView(APIView):
    permission_classes = [AllowAny]
    """Page data: shows which agents are currently assigned to which projects and tasks.
    Lets you pick which agents are 'active' in the swarm (e.g., exclude Steel for research-only days)."""

    def get(self, request):
        agents_data = []
        for agent in Agent.objects.all():
            current_tasks = list(
                Task.objects.filter(assigned_agents=agent)
                .exclude(status__in=["done"])
                .select_related("project")
                .order_by("status", "-updated_at")
            )
            current_projects = list(
                Project.objects.filter(assigned_agents=agent)
            )
            agents_data.append({
                "id": agent.id,
                "name": agent.name,
                "emoji": agent.emoji,
                "is_active": agent.is_active,
                "is_online": agent.is_online,
                "last_heartbeat": agent.last_heartbeat,
                "last_active": agent.last_active,
                "current_tasks": TaskSerializer(current_tasks, many=True).data,
                "current_projects": [
                    {"id": p.id, "name": p.name, "slug": p.slug, "status": p.status, "priority": p.priority}
                    for p in current_projects
                ],
                "task_summary": {
                    "in_progress": sum(1 for t in current_tasks if t.status == "in_progress"),
                    "todo": sum(1 for t in current_tasks if t.status == "todo"),
                    "blocked": sum(1 for t in current_tasks if t.status == "blocked"),
                    "review": sum(1 for t in current_tasks if t.status == "review"),
                    "backlog": sum(1 for t in current_tasks if t.status == "backlog"),
                },
            })

        # Expose tasks that are still claimable: todo status, no assigned_to
        available_tasks = list(
            Task.objects.filter(status="todo", assigned_to__isnull=True)
            .exclude(assigned_agents__isnull=False)
            .select_related("project", "assigned_to")
            .order_by("project__name", "sort_order")
        )

        return Response({
            "agents": agents_data,
            "available_tasks": TaskSerializer(available_tasks, many=True).data,
            "all_projects": [
                {"id": p.id, "name": p.name, "slug": p.slug, "status": p.status}
                for p in Project.objects.all()
            ],
        })

    def post(self, request):
        """Assign or unassign an agent to a task, or toggle agent active status. Body: {task_id, agent_id, action}"""
        task_id = request.data.get("task_id")
        agent_id = request.data.get("agent_id")
        action = request.data.get("action", "assign")

        # set_active only requires agent_id, not task_id
        if action == "set_active":
            if not agent_id:
                return Response({"error": "agent_id required for set_active"}, status=status.HTTP_400_BAD_REQUEST)
            try:
                agent = Agent.objects.get(id=agent_id)
            except Agent.DoesNotExist:
                return Response({"error": "agent not found"}, status=status.HTTP_404_NOT_FOUND)
            agent.is_active = request.data.get("is_active", True)
            agent.save(update_fields=["is_active"])
            return Response({"status": "ok", "is_active": agent.is_active})

        if not task_id or not agent_id:
            return Response({"error": "task_id and agent_id required"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            task = Task.objects.get(id=task_id)
            agent = Agent.objects.get(id=agent_id)
        except (Task.DoesNotExist, Agent.DoesNotExist):
            return Response({"error": "task or agent not found"}, status=status.HTTP_404_NOT_FOUND)

        if action == "assign":
            task.assigned_agents.add(agent)
            if not task.assigned_to:
                task.assigned_to = agent
                task.save(update_fields=["assigned_to", "updated_at"])
            StatusUpdate.objects.create(
                agent=agent,
                project=task.project,
                task=task,
                message=f"Picked up task: {task.title}",
            )
        elif action == "unassign":
            task.assigned_agents.remove(agent)
            StatusUpdate.objects.create(
                agent=agent,
                project=task.project,
                task=task,
                message=f"Released task: {task.title}",
            )
        else:
            return Response({"error": f"unknown action: {action}"}, status=status.HTTP_400_BAD_REQUEST)

        return Response({"status": "ok"})


class HeartbeatView(APIView):
    permission_classes = [AllowAny]
    """Agent heartbeat endpoint."""

    def post(self, request):
        serializer = HeartbeatSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        agent_id = serializer.validated_data["agent_id"]
        agent = Agent.objects.get(id=agent_id)
        now = timezone.now()
        agent.last_heartbeat = now
        agent.last_active = now  # Update last_active on heartbeat
        agent.save(update_fields=["last_heartbeat", "last_active", "is_active"])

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
            defaults={"model": model, "is_active": True, "last_active": now},
        )

        return Response({
            "status": "ok",
            "agent": agent.name,
            "heartbeat_at": agent.last_heartbeat,
            "last_active": agent.last_active,
            "is_online": agent.is_online,
        })


class ReviewNoteViewSet(viewsets.ModelViewSet):
    permission_classes = [AllowAny]
    queryset = ReviewNote.objects.select_related("project", "task", "created_by").all()
    serializer_class = ReviewNoteSerializer

    def get_queryset(self):
        qs = ReviewNote.objects.select_related(
            "project", "task", "created_by", "auto_task_created"
        )
        project_slug = self.request.query_params.get("project")
        if project_slug:
            qs = qs.filter(project__slug=project_slug)
        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        kind_filter = self.request.query_params.get("kind")
        if kind_filter:
            qs = qs.filter(kind=kind_filter)
        return qs

    def perform_create(self, serializer):
        # Default created_by to Flint if no auth
        agent_id = self.request.data.get("created_by_id", "flint")
        try:
            agent = Agent.objects.get(id=agent_id)
        except Agent.DoesNotExist:
            agent = Agent.objects.filter(is_active=True).first()
        note = serializer.save(created_by=agent)

        # Post a StatusUpdate so it shows in Recent Activity
        StatusUpdate.objects.create(
            agent=agent,
            project=note.project,
            task=note.task,
            message=f"📝 {note.kind.upper()}: {note.title}",
        )

    @action(detail=True, methods=["post"])
    def create_task(self, request, pk=None):
        """Auto-create a task from this review note's suggested_action."""
        note = self.get_object()
        if note.auto_task_created:
            return Response(
                {"error": f"Task already created: #{note.auto_task_created.id}"},
                status=400,
            )

        title = (request.data.get("title") or note.auto_task_title or note.title).strip()
        if not title:
            return Response({"error": "title required"}, status=400)

        agent_id = request.data.get("agent_id", "flint")
        try:
            agent = Agent.objects.get(id=agent_id)
        except Agent.DoesNotExist:
            agent = None

        task = Task.objects.create(
            project=note.project,
            title=title,
            description=note.body,
            plan=note.suggested_action,
            status="backlog",
            
            assigned_to=agent,
        )
        task.assigned_agents.add(agent) if agent else None

        note.auto_task_created = task
        note.auto_task_title = title
        note.status = "in_progress"
        note.save()

        StatusUpdate.objects.create(
            agent=agent,
            project=note.project,
            task=task,
            message=f"🤖 Auto-created task #{task.id} from review note: {title}",
        )

        return Response({
            "task": TaskSerializer(task).data,
            "review_note": ReviewNoteSerializer(note).data,
        })

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        note = self.get_object()
        note.status = "resolved"
        from django.utils import timezone
        note.resolved_at = timezone.now()
        note.save()
        return Response(ReviewNoteSerializer(note).data)
