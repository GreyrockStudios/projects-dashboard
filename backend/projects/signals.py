"""Django signals for real-time dashboard WebSocket broadcasts.

Triggers broadcasts on model save for Agent, Task, and StatusUpdate.
Uses InMemoryChannelLayer for development; switch to Redis for production.
"""

from django.db.models.signals import post_save
from django.dispatch import receiver
from django.utils import timezone

from projects.models import Agent, Task, StatusUpdate


def _broadcast(event_type, model_name, action, data):
    """Send a broadcast event to the dashboard group via the channel layer."""
    try:
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync

        channel_layer = get_channel_layer()
        if channel_layer is None:
            return

        async_to_sync(channel_layer.group_send)(
            "dashboard",
            {
                "type": "dashboard_event",
                "event_type": event_type,
                "model": model_name,
                "action": action,
                "data": data,
                "timestamp": timezone.now().isoformat(),
            },
        )
    except Exception:
        # Silently fail if channels not configured — don't break model saves
        pass


@receiver(post_save, sender=Agent)
def agent_changed(sender, instance, **kwargs):
    """Broadcast when an agent's is_active or other fields change."""
    _broadcast(
        event_type="agent_update",
        model_name="agent",
        action="update",
        data={
            "id": instance.id,
            "name": instance.name,
            "emoji": instance.emoji,
            "is_active": instance.is_active,
            "is_online": instance.is_online,
            "last_heartbeat": instance.last_heartbeat.isoformat() if instance.last_heartbeat else None,
            "last_active": instance.last_active.isoformat() if instance.last_active else None,
        },
    )


@receiver(post_save, sender=Task)
def task_changed(sender, instance, created, **kwargs):
    """Broadcast when a task is created or its status changes."""
    _broadcast(
        event_type="task_created" if created else "task_update",
        model_name="task",
        action="create" if created else "update",
        data={
            "id": instance.id,
            "title": instance.title,
            "status": instance.status,
            "project_id": instance.project_id,
            "project_slug": instance.project.slug if instance.project_id else None,
            "assigned_to_id": instance.assigned_to_id,
            "assigned_to_name": instance.assigned_to.name if instance.assigned_to else None,
        },
    )


@receiver(post_save, sender=StatusUpdate)
def status_update_created(sender, instance, created, **kwargs):
    """Broadcast when a new status update is created."""
    if created:
        _broadcast(
            event_type="status_update",
            model_name="status_update",
            action="create",
            data={
                "id": instance.id,
                "agent_id": instance.agent_id,
                "agent_name": instance.agent.name,
                "agent_emoji": instance.agent.emoji,
                "project_id": instance.project_id,
                "project_name": instance.project.name if instance.project else None,
                "task_id": instance.task_id,
                "message": instance.message,
                "is_blocker": instance.is_blocker,
            },
        )
