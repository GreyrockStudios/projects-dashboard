import os, sys
sys.path.insert(0, "/opt/projects-dashboard/backend")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
os.environ["POSTGRES_HOST"] = "localhost"
import django; django.setup()
from projects.models import ReviewNote
n = ReviewNote.objects.get(id=8)
n.auto_task_created = None
n.status = "open"
n.save()
print("reset", n.status)
