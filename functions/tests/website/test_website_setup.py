"""
Setting up an organisation's website: only super admins can start one, a retry carries on without repeating work, and
solo's shared settings (every site's preview tokens and Edge Config) are never lost.
"""
import json
import os
from datetime import datetime, timedelta, timezone
from unittest import mock

import pytest
from botocore.exceptions import ClientError

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("CORE_TABLE_NAME", "test-core")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

from privileged.website import lambda_website as api
from privileged.website import lambda_website_setup as setup
from privileged.website.website_record import STEPS, now_iso

SUPER_ADMIN = {"admin": '["superadmin"]', "organisations": "{}"}
ORG_ADMIN = {"admin": '["admin"]', "organisations": '{"demo": ["admin"]}'}
BODY = {"site_name": "Demo", "editor_email": " Editor@Example.com "}
OLD_RUN = "2020-01-01T00:00:00.000Z"


def conditional_failure(*_, **__):
    raise ClientError({"Error": {"Code": "ConditionalCheckFailedException"}}, "PutItem")


def request(method, who=SUPER_ADMIN, organisation="demo", body=None):
    return {
        "requestContext": {"http": {"method": method}, "authorizer": {"lambda": who}},
        "pathParameters": {"organisationId": organisation} if organisation else None,
        "body": json.dumps(body) if body else None,
    }


@pytest.fixture
def stored():
    """The core table, holding the organisation and perhaps its website."""
    items = {"ORG#demo": {"PK": "ORG#demo", "status": "active"}}
    table = mock.Mock()
    table.get_item.side_effect = lambda Key, **_: {"Item": items[Key["PK"]]} if Key["PK"] in items else {}
    table.put_item.side_effect = lambda Item, **_: items.update({Item["PK"]: Item})
    with mock.patch.object(api, "table", table), \
            mock.patch.object(api, "trigger_eventbridge_event", return_value=True) as sent:
        yield items, table, sent


def website(**fields):
    return {"PK": "WEBSITE#demo", "SK": "WEBSITE#demo", "organisation": "demo", "run_id": "run1", "site_name": "Demo",
            "editor_email": "editor@example.com", "status": "running", "started_at": now_iso(), "steps": {}, **fields}


@pytest.mark.parametrize("method,organisation", [("GET", None), ("GET", "demo"), ("POST", "demo")])
def test_only_super_admins(stored, method, organisation):
    response = api.lambda_handler(request(method, ORG_ADMIN, organisation, BODY), None)
    assert response["statusCode"] == 403
    assert not stored[1].put_item.called


def test_start_keeps_the_email_out_of_the_event(stored):
    items, _, sent = stored
    response = api.lambda_handler(request("POST", body=BODY), None)
    assert response["statusCode"] == 202
    assert items["WEBSITE#demo"]["editor_email"] == "editor@example.com"
    assert sent.call_args.kwargs["data"] == {"run_id": items["WEBSITE#demo"]["run_id"]}


@pytest.mark.parametrize("existing,status", [
    (website(), 409),
    (website(status="complete"), 409),
    (website(status="failed"), 202),
    (website(started_at=OLD_RUN), 202),
])
def test_start_again(stored, existing, status):
    stored[0]["WEBSITE#demo"] = {**existing, "project_id": "abc123", "steps": {"project": "done"}}
    assert api.lambda_handler(request("POST", body=BODY), None)["statusCode"] == status
    assert stored[0]["WEBSITE#demo"]["project_id"] == "abc123"
    assert stored[0]["WEBSITE#demo"]["steps"] == {"project": "done"}


def test_two_people_starting_at_once(stored):
    stored[1].put_item.side_effect = conditional_failure
    assert api.lambda_handler(request("POST", body=BODY), None)["statusCode"] == 409
    assert not stored[2].called


@pytest.mark.parametrize("body", [{}, {"site_name": "Demo"}, {"site_name": "Demo", "editor_email": "nope"}, {"project_id": "../x"}])
def test_bad_request(stored, body):
    assert api.lambda_handler(request("POST", body={**body, "x": 1}), None)["statusCode"] == 400


def test_unknown_or_archived_organisation(stored):
    assert api.lambda_handler(request("POST", organisation="other", body=BODY), None)["statusCode"] == 404
    stored[0]["ORG#demo"]["status"] = "archived"
    assert api.lambda_handler(request("POST", body=BODY), None)["statusCode"] == 404


def start(body):
    return api.lambda_handler(request("POST", body=body), None)["statusCode"]


def test_connect_needs_only_the_project(stored):
    assert start({"project_id": " abc123 "}) == 202
    record = stored[0]["WEBSITE#demo"]
    assert record["project_id"] == "abc123" and record["existing_project"] is True


def test_switching_between_new_and_existing_starts_afresh(stored):
    stored[0]["WEBSITE#demo"] = website(status="failed", project_id="made1", steps={"project": "done"}, invited=["a@b.c"], deployment_id="d1")
    assert start({"project_id": "abc123"}) == 202
    record = stored[0]["WEBSITE#demo"]
    assert (record["project_id"], record["steps"]) == ("abc123", {}) and not {"invited", "deployment_id"} & set(record)

    record.update(status="failed", steps={"project": "done"})
    assert start({"project_id": "abc123"}) == 202
    assert stored[0]["WEBSITE#demo"]["steps"] == {"project": "done"}

    stored[0]["WEBSITE#demo"]["status"] = "failed"
    assert start(BODY) == 202
    record = stored[0]["WEBSITE#demo"]
    assert record["steps"] == {} and "project_id" not in record and "existing_project" not in record


def test_connecting_the_project_it_made_carries_on(stored):
    stored[0]["WEBSITE#demo"] = website(status="failed", project_id="made1", steps={"project": "done"})
    assert start({"project_id": "made1"}) == 202
    assert stored[0]["WEBSITE#demo"]["steps"] == {"project": "done"}


def test_a_missed_event_can_be_retried_sooner(stored):
    three_minutes_ago = (datetime.now(timezone.utc) - timedelta(minutes=3)).isoformat()
    stored[0]["WEBSITE#demo"] = website(started_at=three_minutes_ago)
    assert start(BODY) == 409
    stored[0]["WEBSITE#demo"]["status"] = "requested"
    assert start(BODY) == 202


def test_a_run_that_died_shows_as_failed(stored):
    stored[0]["WEBSITE#demo"] = website(started_at=OLD_RUN)
    body = json.loads(api.lambda_handler(request("GET"), None)["body"])
    assert body["status"] == "failed"
    assert [step["id"] for step in body["steps"]] == [step for step, _ in STEPS]


# ---------------------------------------------------------------------------
# The background lambda, against a pretend Sanity and Vercel
# ---------------------------------------------------------------------------

class Services:
    def __init__(self):
        self.calls = []
        self.projects = {}
        self.variable = {"id": "env1", "key": "SANITY_PREVIEW_TOKENS_JSON", "type": "encrypted", "target": ["production"]}
        self.tokens = '{"old1": "old-token"}'
        self.solo = {"domains": {"demo": ["demo.example"]}, "themes": {}, "sanityProjects": {"other": {"projectId": "old1", "dataset": "production"}}}
        self.ready = {"readyState": "READY", "readySubstate": "PROMOTED"}
        self.fail = None
        self.datasets = [{"name": "production", "aclMode": "public"}]
        self.hooks = (200, [])
        self.lose_first_write = False

    def made(self, method, part):
        return [body for m, url, body in self.calls if m == method and part in url]

    def call(self, method, url, token, body=None, allow=()):
        url = url.split("?")[0]
        self.calls.append((method, url, body))
        if self.fail and self.fail[0] == method and self.fail[1] in url:
            raise setup.SetupError("failed on purpose")
        if "sanity.io" in url:
            assert token == "sanity-token"
            if method == "GET" and url.endswith("/datasets"):
                return 200, self.datasets
            if method == "GET" and "/hooks/" in url:
                return self.hooks
            if url.endswith("/projects"):
                self.projects[body["id"]] = {"id": body["id"], "organizationId": body["organizationId"]}
                return 201, self.projects[body["id"]]
            if method == "GET" and "/v2021-06-07/projects/" in url:
                project = self.projects.get(url.rsplit("/", 1)[1])
                return (200, project) if project else (404, {})
            if url.endswith("/tokens"):
                return 201, {"id": "tok1", "key": "new-token"}
            return 200, {}
        assert token == "vercel-token"
        if url.endswith("/env"):
            return 200, {"envs": [self.variable, {"id": "x", "key": "OTHER", "target": ["production"]}]}
        if "/env/" in url:
            if method == "PATCH":
                self.tokens = body["value"]
            return 200, {"value": self.tokens}
        if "/aliases/" in url:
            return 200, {"projectId": "solo", "deploymentId": "live1"}
        if url.endswith("/deployments"):
            return 200, {"id": "new1"}
        if url.endswith("/live1"):
            return 200, {"name": "solo", "gitSource": {"type": "github", "repoId": 1, "ref": "main", "sha": "abc"}}
        if url.endswith("/new1"):
            return 200, self.ready
        if url.endswith("/item/solo"):
            return 200, {"value": json.loads(json.dumps(self.solo))}
        if url.endswith("/items"):
            if self.lose_first_write:
                self.lose_first_write = False
            else:
                self.solo = body["items"][0]["value"]
            return 200, {}
        raise AssertionError(f"Unexpected {method} {url}")


SETTINGS = {
    "UPDATE_SOLO": True, "STUDIO_ORIGINS": ["https://core.example", "https://local.example"], "SANITY_ORGANISATION_ID": "org1",
    "SANITY_MANAGEMENT_TOKEN": "sanity-token",
    "SANITY_WEBHOOK_URL": "https://solo.example/api/sanity/revalidate", "SANITY_WEBHOOK_SECRET": "secret",
    "VERCEL_API_TOKEN": "vercel-token", "VERCEL_TEAM_ID": "team1", "VERCEL_SOLO_PROJECT_ID": "solo",
    "VERCEL_EDGE_CONFIG_ID": "ecfg_1",
}


@pytest.fixture
def services():
    services = Services()
    with mock.patch.multiple(setup, table=mock.Mock(), call=services.call, **SETTINGS), mock.patch.object(setup.time, "sleep"):
        yield services


def run(record, minutes_left=10):
    setup.run_setup(record, mock.Mock(get_remaining_time_in_millis=lambda: minutes_left * 60_000))
    return record


def test_full_setup(services):
    record = run(website())
    assert record["status"] == "complete", record.get("error")
    assert {step for step, status in record["steps"].items() if status != "done"} == {"invites"}
    assert record["steps"]["invites"] == "manual"
    assert json.loads(services.tokens) == {"old1": "old-token", record["project_id"]: "new-token"}
    assert services.solo["sanityProjects"] == {
        "other": {"projectId": "old1", "dataset": "production"},
        "demo": {"projectId": record["project_id"], "dataset": "production"},
    }
    assert services.solo["domains"] == {"demo": ["demo.example"]}
    deployment = services.made("POST", "/deployments")[0]
    assert deployment["gitSource"]["sha"] == "abc" and "deploymentId" not in deployment
    assert "new-token" not in json.dumps(record)


def test_other_stages_leave_solo_alone(services):
    with mock.patch.object(setup, "UPDATE_SOLO", False):
        record = run(website())
    assert record["status"] == "complete"
    assert {step for step, status in record["steps"].items() if status == "skipped"} == setup.SOLO_STEPS
    assert not [url for _, url, _ in services.calls if "vercel" in url]


@pytest.mark.parametrize("failing,step", [
    (("PUT", "/datasets/"), "dataset"), (("POST", "/hooks/"), "webhook"), (("POST", "/mutate/"), "content"),
    (("PATCH", "/env/"), "preview_token"), (("POST", "/deployments"), "deploy"), (("PATCH", "/items"), "connect"),
])
def test_retry_carries_on_from_the_failed_step(services, failing, step):
    services.fail = failing
    record = run(website())
    assert record["status"] == "failed" and record["steps"][step] == "failed"
    assert "demo" not in services.solo["sanityProjects"]
    services.fail = None
    run(record)
    assert record["status"] == "complete"
    assert len(services.projects) == 1


def test_project_made_but_not_recorded_is_reused(services):
    services.projects["mine1"] = {"id": "mine1", "organizationId": "org1"}
    record = run(website(project_id="mine1"))
    assert record["status"] == "complete"
    assert not services.made("POST", "/projects/mine1x") and list(services.projects) == ["mine1"]


@pytest.mark.parametrize("value", ["", None, "not json", "[]", '{"old1": 1}'])
def test_unreadable_tokens_stop_it_before_anything_is_made(services, value):
    services.tokens = value
    record = run(website())
    assert record["status"] == "failed" and services.tokens == value
    assert not services.projects and not services.made("PATCH", "")


def test_sensitive_tokens_variable_stops_it(services):
    services.variable["type"] = "sensitive"
    record = run(website())
    assert "sensitive" in record["error"] and not services.projects


def test_unsaved_token_is_deleted(services):
    services.fail = ("PATCH", "/env/")
    run(website())
    assert services.made("DELETE", "/tokens/tok1")
    assert json.loads(services.tokens) == {"old1": "old-token"}


def test_failed_deployment_is_replaced_on_retry(services):
    services.ready = {"readyState": "ERROR"}
    record = run(website())
    assert record["status"] == "failed" and record["deployment_id"] is None
    services.ready = {"readyState": "READY", "readySubstate": "PROMOTED"}
    run(record)
    assert record["status"] == "complete" and len(services.made("POST", "/deployments")) == 2


def test_slow_deployment_is_waited_for_on_retry(services):
    services.ready = {"readyState": "BUILDING"}
    record = run(website(), minutes_left=0)
    assert "still deploying" in record["error"] and "demo" not in services.solo["sanityProjects"]
    services.ready = {"readyState": "READY", "readySubstate": "PROMOTED"}
    run(record)
    assert record["status"] == "complete" and len(services.made("POST", "/deployments")) == 1


def test_lost_edge_config_write_is_repeated(services):
    services.lose_first_write = True
    assert run(website())["status"] == "complete"
    assert "demo" in services.solo["sanityProjects"]


def test_existing_website_is_left_alone(services):
    services.solo["sanityProjects"]["demo"] = {"projectId": "theirs", "dataset": "production"}
    record = run(website())
    assert "already has a website" in record["error"]
    assert not services.projects and services.solo["sanityProjects"]["demo"]["projectId"] == "theirs"


def connect(services, **fields):
    services.projects.setdefault("mine1", {"id": "mine1", "organizationId": "org1"})
    return run(website(project_id="mine1", existing_project=True, site_name="", editor_email="", **fields))


def test_connect_existing_project(services):
    record = connect(services)
    assert record["status"] == "complete", record.get("error")
    assert record["steps"]["content"] == record["steps"]["invites"] == "skipped"
    assert list(services.projects) == ["mine1"] and not services.made("POST", "/mutate/")
    assert not services.made("PUT", "/datasets/")
    assert json.loads(services.tokens) == {"old1": "old-token", "mine1": "new-token"}
    assert services.solo["sanityProjects"]["demo"] == {"projectId": "mine1", "dataset": "production"}


def test_connect_with_someone_to_invite(services):
    services.projects["mine1"] = {"id": "mine1", "organizationId": "org1"}
    record = run(website(project_id="mine1", existing_project=True))
    assert record["status"] == "complete" and record["steps"]["invites"] == "manual"


def test_setup_stopped_by_invites_carries_on(services):
    """Setups from when invites were sent by the lambda, and refused."""
    services.projects["mine1"] = {"id": "mine1", "organizationId": "org1"}
    done = {step: "done" for step in ("project", "dataset", "cors", "webhook", "content")}
    record = run(website(project_id="mine1", steps={**done, "invites": "failed"}))
    assert record["status"] == "complete"
    assert not services.made("PUT", "/datasets/") and not services.made("POST", "/mutate/")


def test_connect_keeps_a_saved_token(services):
    services.tokens = '{"old1": "old-token", "mine1": "its-token"}'
    assert connect(services)["status"] == "complete"
    assert not services.made("POST", "/tokens") and json.loads(services.tokens)["mine1"] == "its-token"


@pytest.mark.parametrize("hooks,step,made", [
    ((401, {}), "skipped", 0), ((200, [{"url": "https://x.example/api/sanity/revalidate"}]), "done", 0), ((200, []), "done", 1),
])
def test_connect_webhook(services, hooks, step, made):
    services.hooks = hooks
    record = connect(services)
    assert record["status"] == "complete" and record["steps"]["webhook"] == step
    assert len(services.made("POST", "/hooks/")) == made


@pytest.mark.parametrize("change,error", [
    (lambda s: s.projects.update(mine1={"id": "mine1", "organizationId": "someone-else"}), "isn't in Dance Engine's"),
    (lambda s: s.datasets.clear(), "no production dataset"),
    (lambda s: s.datasets[0].update(aclMode="private"), "isn't public"),
    (lambda s: s.solo["sanityProjects"].update(other={"projectId": "mine1", "dataset": "production"}), "another organisation's"),
])
def test_connect_refuses_unusable_projects(services, change, error):
    change(services)
    before = json.dumps(services.solo)
    record = connect(services)
    assert error in record["error"]
    assert json.dumps(services.solo) == before and not services.made("POST", "")


def test_missing_settings_stop_it(services):
    with mock.patch.object(setup, "SANITY_WEBHOOK_SECRET", ""):
        record = run(website())
    assert "SANITY_WEBHOOK_SECRET" in record["error"] and not services.calls


def test_repeated_event_is_ignored():
    table = mock.Mock()
    table.update_item.side_effect = conditional_failure
    with mock.patch.object(setup, "table", table), mock.patch.object(setup, "run_setup") as started:
        setup.lambda_handler({"detail": {"organisation": "demo", "data": {"run_id": "run1"}}}, None)
    assert not started.called
