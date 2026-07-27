from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [
        ("projects", "0005_alter_reviewnote_kind"),
    ]
    operations = [
        migrations.AddField(
            model_name="statusupdate",
            name="update_type",
            field=models.CharField(max_length=30, blank=True, default="", help_text="Type of update: agent_toggle, task_claimed, task_blocked, plan_approved, task_completed, status_change"),
        ),
    ]
