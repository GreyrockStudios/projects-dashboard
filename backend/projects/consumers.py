"""WebSocket consumers for real-time dashboard updates.

Broadcasts updates to /ws/dashboard/ when:
- Agent is_active changes
- Task status changes
- New StatusUpdate is created
"""

import json
from channels.generic.websocket import AsyncWebsocketConsumer


class DashboardConsumer(AsyncWebsocketConsumer):
    """WebSocket consumer that broadcasts dashboard events."""

    async def connect(self):
        await self.channel_layer.group_add("dashboard", self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard("dashboard", self.channel_name)

    async def receive(self, text_data):
        """Handle incoming messages from the WebSocket."""
        try:
            data = json.loads(text_data)
        except json.JSONDecodeError:
            return

        msg_type = data.get("type")
        if msg_type == "ping":
            await self.send(text_data=json.dumps({"type": "pong"}))

    async def dashboard_event(self, event):
        """Handler for dashboard broadcast events."""
        await self.send(text_data=json.dumps({
            "type": event.get("event_type", "update"),
            "model": event.get("model"),
            "action": event.get("action"),
            "data": event.get("data"),
            "timestamp": event.get("timestamp"),
        }))
