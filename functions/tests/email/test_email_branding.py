import os
import sys
from types import SimpleNamespace

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("BREVO_API_KEY", "test")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "email"))
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", ".scripts"))

import lambda_email  # noqa: E402
import migrate_theme_palette  # noqa: E402

LEGACY = {
    "colour_primary": "#E76F51",
    "colour_background_light": "#fafafa",
    "colour_background_dark": "#101010",
    "colour_surface_dark": "#202",
}


def org(theme):
    return SimpleNamespace(name="Demo", logo=None, theme=theme)


def test_legacy_theme_keeps_old_variable_names_and_gets_new_ones():
    css = lambda_email._email_branding_params(org(LEGACY))["css_vars"]
    assert "--org-color-primary: #e76f51;" in css
    assert "--org-color-background-dark: #101010;" in css
    assert "--area-section-main: #101010;" in css
    assert "--area-section-alt: #220022;" in css
    assert "--brand-primary-text: #0f172a;" in css or "--brand-primary-text: #ffffff;" in css


def test_palette_theme_ignores_old_fields():
    theme = {**LEGACY, "palette_version": 2, "colour_page": "#123456", "colour_accent": "#ffcc00"}
    css = lambda_email._email_branding_params(org(theme))["css_vars"]
    assert "--area-page: #123456;" in css
    assert "--brand-accent: #ffcc00;" in css
    assert "--brand-accent-text: #0f172a;" in css
    assert "#101010" not in css


def test_event_theme_over_org_and_custom_css():
    event = {"palette_version": 2, "colour_primary": "#00ff00", "css_vars": ".x{}"}
    css = lambda_email._email_branding_params(org({**LEGACY, "css_vars": ".org{}"}), event)["css_vars"]
    assert "--brand-primary: #00ff00;" in css
    assert "--area-page: #fafafa;" in css
    assert css.endswith(".x{}")

    alone = lambda_email._email_branding_params(org(LEGACY), {**event, "inherit_organisation_theme": False})["css_vars"]
    assert "#fafafa" not in alone


def test_migration_fields_match_the_site_mapping():
    assert migrate_theme_palette.palette_fields(LEGACY) == {
        "colour_primary": "#e76f51",
        "colour_page": "#fafafa",
        "colour_section_main": "#101010",
        "colour_section_alt": "#220022",
        "palette_version": 2,
    }
    assert migrate_theme_palette.needs_migration(LEGACY)
    assert not migrate_theme_palette.needs_migration({"palette_version": 2})
    assert not migrate_theme_palette.needs_migration(None)
