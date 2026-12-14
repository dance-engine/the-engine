## python libraries
import os
import json
import boto3 # not a python library but is included in lambda without need to install it
import logging
import sys
import requests
import smtplib
import traceback
import uuid
from email.message import EmailMessage

## installed packages
from boto3.dynamodb.conditions import Key
# from botocore.exceptions import ClientError
#from ksuid import KsuidMs # layer: utils

## custom scripts
sys.path.append(os.path.dirname(__file__))
from _shared.parser import parse_event
from _shared.DecimalEncoder import DecimalEncoder
from _pydantic.models.models_extended import OrganisationModel
from _pydantic.email_models import EmailTemplates, JobTypes, EmailRecipient, EmailJob

## logger setup
logger = logging.getLogger()
logger.setLevel("INFO")

## aws resources an clients
db = boto3.resource("dynamodb")

## ENV variables
# will throw an error if the env variable does not exist
STAGE_NAME = os.environ.get('STAGE_NAME') or (_ for _ in ()).throw(KeyError("Environment variable 'STAGE_NAME' not found"))
BREVO_API_KEY = os.environ.get('BREVO_API_KEY') or (_ for _ in ()).throw(KeyError("Environment variable 'BREVO_API_KEY' not found"))
ORG_TABLE_NAME_TEMPLATE = os.environ.get('ORG_TABLE_NAME_TEMPLATE') or (_ for _ in ()).throw(KeyError("Environment variable 'ORG_TABLE_NAME_TEMPLATE' not found"))
MAILDEV_IP = os.environ.get('MAILDEV_IP', "localhost")

def _theme_as_dict(theme):
    if theme is None:
        return {}
    if hasattr(theme, "model_dump"):
        return theme.model_dump(mode="json", exclude_none=True)
    return theme if isinstance(theme, dict) else {}

def _email_branding_params(organisation_settings: OrganisationModel, event_theme=None, event_logo_url=None):
    organisation_theme = _theme_as_dict(getattr(organisation_settings, "theme", None))
    event_theme = _theme_as_dict(event_theme)

    inherit_organisation_theme = event_theme.get("inherit_organisation_theme", True)
    effective_theme = dict(organisation_theme) if inherit_organisation_theme else {}
    effective_theme.update({
        key: value
        for key, value in event_theme.items()
        if key != "inherit_organisation_theme"
        and value is not None
        and (not isinstance(value, str) or value.strip())
    })

    # Email templates consume css_vars. Expose the same base colour tokens used
    # by the site theme, then append any custom CSS configured for that theme.
    css_variables = {
        "colour_primary": "--org-color-primary",
        "colour_secondary": "--org-color-secondary",
        "colour_background_light": "--org-color-background-light",
        "colour_background_dark": "--org-color-background-dark",
        "colour_surface_light": "--org-color-surface-light",
        "colour_surface_dark": "--org-color-surface-dark",
    }
    declarations = [
        f"{css_variables[field]}: {effective_theme[field]};"
        for field in css_variables
        if effective_theme.get(field)
    ]
    css_vars = ""
    if declarations:
        css_vars = ":root { " + " ".join(declarations) + " }"
    custom_css = effective_theme.get("css_vars")
    if custom_css:
        css_vars = f"{css_vars}\n{custom_css}" if css_vars else custom_css

    return {
        "css_vars": css_vars,
        "brand_name": getattr(organisation_settings, "name", "Dance Engine Ticketing"),
        "brand_logo_url": event_logo_url or getattr(organisation_settings, "logo", None),
    }

def _build_brevo_idempotency_key(idempotency_key: str) -> str:
    """
    Brevo expects the idempotency key in UUID format.
    """
    return str(uuid.uuid5(uuid.UUID("7b85d969-417b-4fbf-a11d-95b22d808923"), idempotency_key))

def get_organisation_settings(organisationSlug: str) -> OrganisationModel:
    TABLE_NAME = ORG_TABLE_NAME_TEMPLATE.replace("org_name",organisationSlug)
    table = db.Table(TABLE_NAME)
    logger.info(f"Getting settings of {organisationSlug} from {TABLE_NAME} / ")
    blank_model = OrganisationModel(name="blank", organisation=organisationSlug)

    try:
        result = blank_model.query_gsi(
            table=table,
            index_name="IDXinv", 
            key_condition=Key('PK').eq(f'{blank_model.PK}') & Key('SK').eq(f'{blank_model.SK}'),
            assemble_entites=True
            )
        logger.info(f"Found settings for {organisationSlug}: {result}")
    except Exception as e:
        logger.error(f"DynamoDB query failed to get settings for {organisationSlug}: {e}")
        raise Exception

    return OrganisationModel.model_validate(result)

def _render_tempalte_preview(request: EmailJob):
    logger.info(f"Rendering template preview for template_id: {request.template} with params: {request.params}")

    organisation_settings = get_organisation_settings(request.organisation)
    try:
        template_params = dict(request.params)
        event_theme = template_params.pop("_event_theme", None)
        event_logo_url = template_params.pop("_event_logo_url", None)
        template_params.update(_email_branding_params(organisation_settings, event_theme, event_logo_url))

        try:
            url = "https://api.brevo.com/v3/smtp/template/preview"
            headers = {
                "api-key": BREVO_API_KEY,
                "Content-Type": "application/json"
            }
            payload = {
                "email": "root@engine.dance",
                "templateId": request.template.value,
                "params": template_params,
            }

            response = requests.post(url, headers=headers, json=payload)
            return response.json()
        except Exception as e:
            logger.error("Exception when calling Brevo API: %s\n", e)
            return e
    except Exception as e:
        logger.error("Unexpected error occured: %s\n", e)
        return e    

def _send_email_preview(request: EmailJob, html_content, subject):
    '''    
    Send email in preview mode
    '''    

    port = 1025
    smtp_server = MAILDEV_IP
    login = "987p6absdkjl"
    password = "875sadv&oa8s7td"

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = "ticketing@danceengine.co.uk"
    message["To"] = request.recipient.email
    message.set_content("HTML preview attached. Open this email in an HTML-capable client.")
    message.add_alternative(html_content, subtype="html", charset="utf-8")

    # Send the email using smtplib
    try:
        with smtplib.SMTP(smtp_server, port) as server:
            server.login(login, password)
            server.send_message(message)
        logger.info("Email sent successfully in preview")
        return "Preview Success"
    except Exception as e:
        logger.error("Failed to send email in preview: %s", e)
        logger.error(f"{traceback.format_exc()}")
        return e


def send_email(request: EmailJob):
    logger.info(f"Sending email with details: {request}")

    organisation_settings = get_organisation_settings(request.organisation)
    try:
        template_params = dict(request.params)
        event_theme = template_params.pop("_event_theme", None)
        event_logo_url = template_params.pop("_event_logo_url", None)
        template_params.update(_email_branding_params(organisation_settings, event_theme, event_logo_url))

        try:
            logger.info("Attempting to send email via Brevo")
            brevo_idempotency_key = _build_brevo_idempotency_key(request.idempotency_key)
            logger.info(f"Using Brevo idempotency key {brevo_idempotency_key} for email job {request.job_id}")

            url = "https://api.brevo.com/v3/smtp/email"
            headers = {
                "api-key": BREVO_API_KEY,
                "Content-Type": "application/json"
            }
            payload = {
                "to": [{"email": request.recipient.email, "name": request.recipient.name}],
                "templateId": request.template.value,
                "params": template_params,
                "headers": {
                    "Idempotency-Key": brevo_idempotency_key
                },
            }

            response = requests.post(url, headers=headers, json=payload)

            if response.status_code >= 400:
                logger.warning(f"Brevo email send returned status {response.status_code} for job {request.job_id}: {response.text}")
                try:
                    response_json = response.json()
                except ValueError:
                    response_json = {}

                if response_json.get("code") == "duplicate_parameter":
                    logger.info(f"Brevo suppressed duplicate email send for job {request.job_id} using idempotency key {brevo_idempotency_key}")

            return response
        except Exception as e:
            logger.error("Exception when calling Brevo API: %s\n", e)
            return e
    except Exception as e:
        logger.error("Unexpected error occured: %s\n", e)
        return e

def process_email_job(request: EmailJob):
    logger.info("Processing email job %s for organisation %s", request.job_id, request.organisation)

    if STAGE_NAME == "preview":
        preview_content = _render_tempalte_preview(request)
        if isinstance(preview_content, Exception):
            logger.error("Template preview generation failed for job %s: %s", request.job_id, str(preview_content))
            return preview_content

        preview_send_result = _send_email_preview(
            request,
            preview_content.get("html", ""),
            preview_content.get("subject", "Email Preview"),
        )
        return preview_send_result

    return send_email(request)

def is_retryable_email_result(result) -> bool:
    if isinstance(result, Exception):
        return True

    if isinstance(result, requests.Response):
        return result.status_code >= 500

    return False

def lambda_handler(event, context):

    logger.info("Received event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))

    if event.get("Records") and event.get("Records", [])[0].get("eventSource") == "aws:sqs":
        logger.info("Triggered by SQS")
        batch_failures = []

        for record in event.get("Records", []):
            try:
                parsed_message = parse_event(record.get("body"))
                validated_request = EmailJob.model_validate(parsed_message)
                result = process_email_job(validated_request)

                if is_retryable_email_result(result):
                    logger.error("Email job failed for record %s with retryable result: %s", record.get("messageId"), str(result))
                    batch_failures.append({"itemIdentifier": record.get("messageId")})
                else:
                    logger.info("Email job completed for record %s", record.get("messageId"))
            except Exception:
                logger.error("Failed processing SQS email record\n%s", traceback.format_exc())
                batch_failures.append({"itemIdentifier": record.get("messageId")})

        return {"batchItemFailures": batch_failures}
    
    else:
        logger.info("Received EventBridge event: %s", json.dumps(event, indent=2, cls=DecimalEncoder))
        logger.error("Unsupported event source")
