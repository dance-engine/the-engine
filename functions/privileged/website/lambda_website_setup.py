"""
Sets up an organisation's website in the background: its Sanity project, then solo.

Each finished step is saved on the record, so a retry carries on from the one that failed. Steps that could have
half finished check what already exists.
"""
## python libraries
import json
import os
import secrets
import string
import time
import boto3
import logging
import traceback
from urllib import error as urlerror, parse as urlparse, request as urlrequest

## installed packages
from botocore.exceptions import ClientError

## custom scripts
from privileged.website.website_record import STEPS, now_iso, website_key

## logger setup
logger = logging.getLogger()
logger.setLevel("INFO")

## ENV variables
# will throw an error if the env variable does not exist
CORE_TABLE_NAME = os.environ.get('CORE_TABLE_NAME') or (_ for _ in ()).throw(KeyError("Environment variable 'CORE_TABLE_NAME' not found"))
# Solo and its Edge Config are shared by every stage, so only prod changes them.
UPDATE_SOLO = os.environ.get("STAGE_NAME") == "prod"
STUDIO_ORIGINS = os.environ.get("STUDIO_ORIGINS", "").split()
SANITY_ORGANISATION_ID = os.environ.get("SANITY_ORGANISATION_ID", "")
SANITY_MANAGEMENT_TOKEN = os.environ.get("SANITY_MANAGEMENT_TOKEN", "")
SANITY_ADMIN_EMAIL = os.environ.get("SANITY_ADMIN_EMAIL", "")
SANITY_WEBHOOK_URL = os.environ.get("SANITY_WEBHOOK_URL", "")
SANITY_WEBHOOK_SECRET = os.environ.get("SANITY_WEBHOOK_SECRET", "")
VERCEL_API_TOKEN = os.environ.get("VERCEL_API_TOKEN", "")
VERCEL_TEAM_ID = os.environ.get("VERCEL_TEAM_ID", "")
VERCEL_SOLO_PROJECT_ID = os.environ.get("VERCEL_SOLO_PROJECT_ID", "")
VERCEL_EDGE_CONFIG_ID = os.environ.get("VERCEL_EDGE_CONFIG_ID", "")

DATASET = "production"
TOKENS_VARIABLE = "SANITY_PREVIEW_TOKENS_JSON"
SANITY_API = "https://api.sanity.io/v2021-06-07"
SANITY_ACCESS_API = "https://api.sanity.io/v2025-07-11/access"
VERCEL_API = "https://api.vercel.com"
SOLO_STEPS = {"preview_token", "deploy", "connect"}

LOCK_KEY = {"PK": "WEBSITE#lock", "SK": "WEBSITE#lock"}
LOCK_SECONDS = 120
POLL_SECONDS = 15
# Stop waiting with enough time left to save the result.
SPARE_MS = 45_000

## aws resources an clients
db = boto3.resource("dynamodb")
table = db.Table(CORE_TABLE_NAME)


class Superseded(Exception):
    """A newer run has taken over the record."""


class SetupError(Exception):
    """A problem to show in the core app. The message must never hold a token."""


# ---------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------

def call(method: str, url: str, token: str, body: dict | None = None, allow: tuple = ()) -> tuple[int, dict | list]:
    """One JSON request. Any failed status not in `allow` raises. Bodies aren't logged, as some hold tokens."""
    request = urlrequest.Request(
        url,
        method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": "dance-engine"},
    )
    where = f"{method} {urlparse.urlsplit(url).netloc}{urlparse.urlsplit(url).path}"
    try:
        with urlrequest.urlopen(request, timeout=60) as response:
            status, text = response.status, response.read().decode()
    except urlerror.HTTPError as e:
        status, text = e.code, e.read().decode(errors="replace")
    except (urlerror.URLError, TimeoutError) as e:
        raise SetupError(f"No answer from {where}: {e}")

    logger.info("%s: %s", where, status)
    try:
        payload = json.loads(text) if text else {}
    except ValueError:
        payload = {}
    if status >= 400 and status not in allow:
        detail = payload.get("message") or payload.get("error") if isinstance(payload, dict) else None
        if isinstance(detail, dict):
            detail = detail.get("message") or detail.get("description")
        raise SetupError(f"{where} failed ({status}): {detail or 'no details given'}")
    return status, payload


def sanity(method: str, path: str, body: dict | None = None, allow: tuple = ()):
    return call(method, f"{SANITY_API}{path}", SANITY_MANAGEMENT_TOKEN, body, allow)


def vercel(method: str, path: str, body: dict | None = None, **query):
    if VERCEL_TEAM_ID:
        query["teamId"] = VERCEL_TEAM_ID
    url = f"{VERCEL_API}{path}" + (f"?{urlparse.urlencode(query)}" if query else "")
    return call(method, url, VERCEL_API_TOKEN, body)[1]


# ---------------------------------------------------------------------------
# The record
# ---------------------------------------------------------------------------

def save(record: dict, **fields):
    """Saves fields on the record, unless a newer run has taken over."""
    fields["updated_at"] = now_iso()
    record.update(fields)
    try:
        table.update_item(
            Key=website_key(record["organisation"]),
            UpdateExpression="SET " + ", ".join(f"#{name} = :{name}" for name in fields),
            ConditionExpression="run_id = :run_id",
            ExpressionAttributeNames={f"#{name}": name for name in fields},
            ExpressionAttributeValues={":run_id": record["run_id"], **{f":{name}": value for name, value in fields.items()}},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise Superseded("A newer setup has taken over")
        raise


def claim(organisation: str, run_id: str) -> dict | None:
    """Marks the run as started. None if it already was, as EventBridge can deliver an event twice."""
    try:
        return table.update_item(
            Key=website_key(organisation),
            UpdateExpression="SET #status = :running",
            ConditionExpression="run_id = :run_id AND #status = :requested",
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={":running": "running", ":requested": "requested", ":run_id": run_id},
            ReturnValues="ALL_NEW",
        )["Attributes"]
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return None
        raise


class SoloLock:
    """One setup at a time changes solo's shared settings, as each change rewrites every site's."""

    def __init__(self, run_id: str):
        self.run_id = run_id

    def __enter__(self):
        for _ in range(LOCK_SECONDS // 5 + 2):
            now = int(time.time())
            try:
                table.put_item(
                    Item={**LOCK_KEY, "run_id": self.run_id, "expires": now + LOCK_SECONDS},
                    ConditionExpression="attribute_not_exists(PK) OR expires < :now",
                    ExpressionAttributeValues={":now": now},
                )
                return self
            except ClientError as e:
                if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
                    raise
            time.sleep(5)
        raise SetupError("Another website setup is still changing the shared settings. Try again shortly.")

    def __exit__(self, *_):
        try:
            table.delete_item(
                Key=LOCK_KEY,
                ConditionExpression="run_id = :run_id",
                ExpressionAttributeValues={":run_id": self.run_id},
            )
        except ClientError:
            logger.warning("Couldn't release the lock: it will expire")


# ---------------------------------------------------------------------------
# Steps: Sanity
# ---------------------------------------------------------------------------

def create_project(record: dict, context):
    if record.get("existing_project"):
        status, project = sanity("GET", f"/projects/{record['project_id']}", allow=(401, 403, 404))
        if status != 200 or project.get("organizationId") != SANITY_ORGANISATION_ID:
            raise SetupError("That project isn't in Dance Engine's Sanity organisation. Check the project ID.")
        return

    # The id is ours and saved first, so a retry finds the project rather than making another.
    if not record.get("project_id"):
        letters = string.ascii_lowercase
        save(record, project_id=secrets.choice(letters) + "".join(secrets.choice(letters + string.digits) for _ in range(9)))

    status, project = sanity("GET", f"/projects/{record['project_id']}", allow=(401, 403, 404))
    if status == 200:
        if project.get("organizationId") != SANITY_ORGANISATION_ID:
            raise SetupError("The project id is used by another Sanity organisation.")
        return

    _, project = sanity("POST", "/projects", {
        "id": record["project_id"],
        "displayName": record["site_name"],
        "organizationId": SANITY_ORGANISATION_ID,
        "createDefaultCorsOrigin": False,
    })
    if project.get("id") and project["id"] != record["project_id"]:
        save(record, project_id=project["id"])


def create_dataset(record: dict, context):
    if record.get("existing_project"):
        datasets = sanity("GET", f"/projects/{record['project_id']}/datasets")[1]
        dataset = next((dataset for dataset in datasets if dataset.get("name") == DATASET), None)
        if not dataset:
            raise SetupError(f"That project has no {DATASET} dataset.")
        if dataset.get("aclMode") != "public":
            raise SetupError(f"That project's {DATASET} dataset isn't public, so the website couldn't read it.")
        return

    sanity("PUT", f"/projects/{record['project_id']}/datasets/{DATASET}", {"aclMode": "public"}, allow=(409,))


def allow_studio(record: dict, context):
    for origin in STUDIO_ORIGINS:
        sanity("POST", f"/projects/{record['project_id']}/cors", {"origin": origin, "allowCredentials": True}, allow=(409,))


def create_webhook(record: dict, context):
    project_id = record["project_id"]
    hooks = f"https://{project_id}.api.sanity.io/v2025-02-19/hooks/projects/{project_id}"
    if record.get("existing_project"):
        # Sanity only lets the token manage webhooks in projects it created. Without one, changes still show on the
        # website, just about a minute later.
        status, existing = call("GET", hooks, SANITY_MANAGEMENT_TOKEN, allow=(401, 403))
        if status != 200:
            return "skipped"
        if any("/api/sanity/revalidate" in (hook.get("url") or "") for hook in existing):
            return
    call("POST", hooks, SANITY_MANAGEMENT_TOKEN, {
        "type": "document",
        "name": "Refresh the website",
        "url": SANITY_WEBHOOK_URL,
        "dataset": DATASET,
        "apiVersion": "v2026-08-01",
        "secret": SANITY_WEBHOOK_SECRET,
        # The payload read by apps/clients/solo/app/api/sanity/revalidate.
        "rule": {
            "on": ["create", "update", "delete"],
            "filter": '_type in ["page", "socialProfile", "testimonial", "logo"]',
            "projection": '{_id, _type, "projectId": sanity::projectId(), "dataset": sanity::dataset(), '
                          '"slug": slug.current, "previousSlug": before().slug.current}',
        },
    }, allow=(409,))


def add_content(record: dict, context):
    """Site settings, which every page links to, and an unpublished home page to start from."""
    if record.get("existing_project"):
        return "skipped"
    call("POST", f"https://{record['project_id']}.api.sanity.io/v2026-08-01/data/mutate/{DATASET}", SANITY_MANAGEMENT_TOKEN, {
        "mutations": [
            {"createIfNotExists": {
                "_id": "site-primary",
                "_type": "site",
                "title": record["site_name"],
                "siteKey": {"_type": "slug", "current": "primary"},
            }},
            {"createIfNotExists": {
                "_id": "drafts.page-home",
                "_type": "page",
                "title": "Home",
                "slug": {"_type": "slug", "current": "home"},
                "site": {"_type": "reference", "_ref": "site-primary", "_weak": True},
                "sections": [],
            }},
        ],
    })


def send_invites(record: dict, context):
    """Administrators, as people can only be that or viewers on Sanity's free plan."""
    path = f"{SANITY_ACCESS_API}/project/{record['project_id']}/invites"
    pending = call("GET", path, SANITY_MANAGEMENT_TOKEN)[1].get("data") or []
    invited = {*record.get("invited", []), *(str(invite.get("email", "")).lower() for invite in pending)}
    # An existing project already has its people: only invite someone if asked to.
    emails = [record["editor_email"]] if record.get("existing_project") else [SANITY_ADMIN_EMAIL.lower(), record["editor_email"]]
    if not any(emails):
        return "skipped"
    for email in dict.fromkeys(emails):
        if email not in invited:
            call("POST", path, SANITY_MANAGEMENT_TOKEN, {"email": email, "role": "administrator"})
        save(record, invited=[*record.get("invited", []), email])


# ---------------------------------------------------------------------------
# Steps: solo
# ---------------------------------------------------------------------------

def read_tokens() -> tuple[dict, dict]:
    """Solo's preview tokens variable and the tokens in it. Raises unless they can definitely be read."""
    path = f"/projects/{VERCEL_SOLO_PROJECT_ID}/env"
    listed = vercel("GET", f"/v10{path}")
    variables = [
        variable for variable in (listed.get("envs", []) if isinstance(listed, dict) else listed)
        if variable.get("key") == TOKENS_VARIABLE and "production" in (variable.get("target") or [])
    ]
    if len(variables) != 1:
        raise SetupError(f"Expected one production {TOKENS_VARIABLE} variable in Vercel, found {len(variables)}.")
    variable = variables[0]
    if variable.get("type") == "sensitive":
        raise SetupError(f"{TOKENS_VARIABLE} is a sensitive variable in Vercel, so the tokens in it can't be read.")

    value = vercel("GET", f"/v1{path}/{variable['id']}").get("value")
    try:
        tokens = json.loads(value)
    except (TypeError, ValueError):
        tokens = None
    if not isinstance(tokens, dict) or not all(isinstance(token, str) for token in tokens.values()):
        raise SetupError(f"{TOKENS_VARIABLE} couldn't be read from Vercel, so it was left alone.")
    return variable, tokens


def save_preview_token(record: dict, context):
    project_id = record["project_id"]
    with SoloLock(record["run_id"]):
        variable, tokens = read_tokens()
        if project_id in tokens:
            return

        # Labels must be unique in a project, and Sanity only shows a token once.
        _, created = sanity("POST", f"/projects/{project_id}/tokens?sendNotification=false", {
            "label": f"Website previews {record['run_id'][:8]}",
            "roleName": "viewer",
        })
        target = variable["target"] if isinstance(variable["target"], list) else [variable["target"]]
        try:
            vercel("PATCH", f"/v9/projects/{VERCEL_SOLO_PROJECT_ID}/env/{variable['id']}", {
                "key": TOKENS_VARIABLE,
                "type": variable["type"],
                "target": target,
                "value": json.dumps({**tokens, project_id: created["key"]}),
            })
            if read_tokens()[1] != {**tokens, project_id: created["key"]}:
                raise SetupError(f"{TOKENS_VARIABLE} isn't what was saved. Check it in Vercel.")
        except SetupError:
            if project_id not in read_tokens()[1]:
                sanity("DELETE", f"/projects/{project_id}/tokens/{created['id']}", allow=(404,))
            raise


def start_deployment() -> str:
    """
    Builds the commit that's live again. Not Vercel's "redeploy", which keeps the variables of the deployment it
    copies, and not the latest commit, which might not have been released.
    """
    # What the live domain points at, which after a rollback isn't the newest deployment.
    live = vercel("GET", f"/v4/aliases/{urlparse.urlsplit(SANITY_WEBHOOK_URL).netloc}")
    if live.get("projectId") != VERCEL_SOLO_PROJECT_ID or not live.get("deploymentId"):
        raise SetupError("Couldn't find the live solo deployment in Vercel.")
    deployment = vercel("GET", f"/v13/deployments/{live['deploymentId']}")

    source = deployment.get("gitSource") or {}
    if not source.get("sha") or not source.get("type"):
        raise SetupError("Couldn't tell which commit solo is running, so it wasn't redeployed.")
    created = vercel("POST", "/v13/deployments", {
        "name": deployment["name"],
        "project": VERCEL_SOLO_PROJECT_ID,
        "target": "production",
        "gitSource": {key: source[key] for key in ("type", "repoId", "ref", "sha") if source.get(key)},
    }, forceNew=1)
    return created["id"]


def deploy_solo(record: dict, context):
    if not record.get("deployment_id"):
        save(record, deployment_id=start_deployment())

    while True:
        deployment = vercel("GET", f"/v13/deployments/{record['deployment_id']}")
        state = deployment.get("readyState")
        if state == "READY" and deployment.get("readySubstate") == "PROMOTED":
            return
        if state in ("ERROR", "CANCELED", "BLOCKED", "DELETED"):
            save(record, deployment_id=None) # so a retry starts a new one
            raise SetupError(f"Solo's deployment didn't finish ({state}). Check it in Vercel.")
        if context.get_remaining_time_in_millis() < SPARE_MS:
            raise SetupError("Solo is built but not live: promote it in Vercel, then retry." if state == "READY"
                             else "Solo is still deploying. Retry to carry on waiting.")
        time.sleep(POLL_SECONDS)


def read_solo_config() -> dict:
    value = vercel("GET", f"/v1/edge-config/{VERCEL_EDGE_CONFIG_ID}/item/solo").get("value")
    if not isinstance(value, dict) or not value.get("domains"):
        raise SetupError("Solo's Edge Config couldn't be read, so it was left alone.")
    return value


def check_not_connected(record: dict):
    projects = read_solo_config().get("sanityProjects") or {}
    existing = projects.get(record["organisation"])
    if existing and existing.get("projectId") != record.get("project_id"):
        raise SetupError("This organisation already has a website.")
    for organisation, project in projects.items():
        if organisation != record["organisation"] and project.get("projectId") == record.get("project_id"):
            raise SetupError("That Sanity project is already another organisation's website.")


def connect_website(record: dict, context):
    """Last, so the organisation never sees a half-finished website."""
    organisation = record["organisation"]
    project = {"projectId": record["project_id"], "dataset": DATASET}
    with SoloLock(record["run_id"]):
        # The core app rewrites the same value (packages/utils/src/solo-edge-config-write.ts) without this lock,
        # so check that ours is still there afterwards.
        for _ in range(3):
            config = read_solo_config()
            projects = config.get("sanityProjects") or {}
            if projects.get(organisation) == project:
                return
            if organisation in projects:
                raise SetupError("This organisation already has a website.")
            vercel("PATCH", f"/v1/edge-config/{VERCEL_EDGE_CONFIG_ID}/items", {"items": [
                {"operation": "upsert", "key": "solo", "value": {**config, "sanityProjects": {**projects, organisation: project}}},
            ]})
            time.sleep(2)
        if (read_solo_config().get("sanityProjects") or {}).get(organisation) != project:
            raise SetupError("The website couldn't be saved to Edge Config. Retry to try again.")


RUN = {
    "project": create_project,
    "dataset": create_dataset,
    "cors": allow_studio,
    "webhook": create_webhook,
    "content": add_content,
    "invites": send_invites,
    "preview_token": save_preview_token,
    "deploy": deploy_solo,
    "connect": connect_website,
}


def check_settings():
    """Everything needed, before anything is created."""
    needed = ["STUDIO_ORIGINS", "SANITY_ORGANISATION_ID", "SANITY_MANAGEMENT_TOKEN", "SANITY_ADMIN_EMAIL",
              "SANITY_WEBHOOK_URL", "SANITY_WEBHOOK_SECRET"]
    if UPDATE_SOLO:
        needed += ["VERCEL_API_TOKEN", "VERCEL_SOLO_PROJECT_ID", "VERCEL_EDGE_CONFIG_ID"]
    missing = [name for name in needed if not globals()[name]]
    if missing:
        raise SetupError(f"Website setup isn't configured. Missing: {', '.join(missing)}.")


def run_setup(record: dict, context):
    steps = dict(record.get("steps") or {})
    current = None
    try:
        check_settings()
        if UPDATE_SOLO:
            check_not_connected(record)
            if steps.get("preview_token") != "done":
                read_tokens() # find out now if they can't be, not after the invites have gone
        for current, _ in STEPS:
            if steps.get(current) == "done" or (steps.get(current) == "skipped" and current not in SOLO_STEPS):
                continue
            if current in SOLO_STEPS and not UPDATE_SOLO:
                steps[current] = "skipped"
                save(record, steps=steps)
                continue
            steps[current] = "running"
            save(record, steps=steps)
            steps[current] = RUN[current](record, context) or "done" # or "skipped"
            save(record, steps=steps)
        save(record, status="complete")
        logger.info("Website set up for %s", record["organisation"])
    except Superseded as e:
        logger.warning("Stopped: %s", e)
    except Exception as e:
        logger.error("Website setup for %s failed at %s: %s", record["organisation"], current, e)
        logger.error(traceback.format_exc())
        if current:
            steps[current] = "failed"
        message = str(e) if isinstance(e, SetupError) else "Something went wrong. Check the website setup logs."
        save(record, status="failed", steps=steps, error=message)


def lambda_handler(event, context):
    detail = event.get("detail", {})
    organisation, run_id = detail.get("organisation"), (detail.get("data") or {}).get("run_id")
    if not organisation or not run_id:
        logger.error("No organisation or run in the event")
        return
    record = claim(organisation, run_id)
    if not record:
        logger.info("Ignoring a run that has already started for %s", organisation)
        return
    run_setup(record, context)
