"""The record of an organisation's website setup, in the core table. Shared by the API and the background lambda."""
from datetime import datetime, timedelta, timezone

# In the order they run.
STEPS = [
    ("project", "Create the Sanity project"),
    ("dataset", "Create the dataset"),
    ("cors", "Allow the editor to connect"),
    ("webhook", "Add the publish webhook"),
    ("content", "Add the starter content"),
    ("invites", "Send the invites"),
    ("preview_token", "Save the preview token"),
    ("deploy", "Redeploy the websites"),
    ("connect", "Connect the website"),
]

# Longer than the background lambda can run for, so a run this old has died.
STALE_AFTER = timedelta(minutes=16)


def website_key(organisation: str) -> dict:
    return {"PK": f"WEBSITE#{organisation}", "SK": f"WEBSITE#{organisation}"}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def is_stale(record: dict) -> bool:
    started = datetime.fromisoformat(record["started_at"].replace("Z", "+00:00"))
    return datetime.now(timezone.utc) - started > STALE_AFTER


def is_running(record: dict) -> bool:
    return record.get("status") in ("requested", "running") and not is_stale(record)


def to_response(record: dict) -> dict:
    """What the core app shows. A run that died is reported as failed, so it can be retried."""
    died = record["status"] in ("requested", "running") and is_stale(record)
    done = record.get("steps") or {}
    return {
        "organisation": record["organisation"],
        "status": "failed" if died else record["status"],
        "error": "The setup stopped unexpectedly." if died else record.get("error"),
        "siteName": record.get("site_name"),
        "editorEmail": record.get("editor_email"),
        "projectId": record.get("project_id"),
        "updatedAt": record.get("updated_at"),
        "steps": [
            {"id": step, "label": label, "status": done.get(step, "pending")}
            for step, label in STEPS
        ],
    }
