"""
Preview and prod organisation stacks are in the same AWS account, so both stages receive every stack event: each must
only act on its own (a deleted preview stack must not archive the organisation in prod).
"""
import os
from unittest import mock

import pytest

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("CORE_TABLE_NAME", "test-core")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

from privileged.eventbridge.provisioned_organisation import lambda_provisioned_organisation as provisioned


def stack_event(stage, status):
    return {"detail": {
        "stack-id": f"arn:aws:cloudformation:eu-west-1:123456789012:stack/{stage}-org-demo/abc-123",
        "status-details": {"status": status},
    }}


@pytest.mark.parametrize("status", ["CREATE_COMPLETE", "DELETE_COMPLETE"])
@pytest.mark.parametrize("stack_stage,handled", [("prod", True), ("preview", False)])
def test_only_own_stage_stacks_are_handled(stack_stage, status, handled):
    organisation = mock.Mock()
    with mock.patch.object(provisioned, "STAGE_NAME", "prod"), mock.patch.object(provisioned, "db"), \
            mock.patch.object(provisioned, "get_organisation_settings", return_value=(organisation, None)) as get:
        provisioned.lambda_handler(stack_event(stack_stage, status), None)
    assert get.called is handled
    assert organisation.upsert.called is handled
