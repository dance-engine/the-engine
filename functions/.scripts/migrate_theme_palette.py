"""
Moves stored themes onto the palette (palette_version 2).

Themes saved before the palette use colour_background_light/dark and colour_surface_light/dark. The sites,
emails and EPOS already read those as page / main section / card / alternate section (see
packages/ui/src/theme/palette.ts), so nothing changes visually; this just writes the new field names so
the theme editor, and anything reading the record directly, sees one format.

What it changes, for each organisation table (and the core table's copies of org themes with --core):
  - the THEME# record of the organisation
  - the theme map on every EVENT# record that has one
Each gets colour_page / colour_card / colour_section_main / colour_section_alt (and colour_primary /
colour_secondary as they were) plus palette_version = 2. The old fields are left in place, so going back to
the previous code still works; they are ignored once palette_version is 2. Records already on version 2 are
skipped. Dry run unless --apply.

  python migrate_theme_palette.py --stage preview --organisation demo
  python migrate_theme_palette.py --stage preview --all-orgs --core
  python migrate_theme_palette.py --stage prod --all-orgs --core --apply
"""
import argparse
import re

import boto3
from boto3.dynamodb.conditions import Attr

PALETTE_VERSION = 2
# Same mapping as legacyPaletteMapping in packages/ui/src/theme/palette.ts: the first name found wins.
LEGACY_PALETTE_FIELDS = {
    "colour_primary": "primary",
    "colour_secondary": "secondary",
    "colour_background_light": "page",
    "colour_background_alt": "page",
    "colour_surface_light": "card",
    "colour_background_dark": "section_main",
    "colour_background": "section_main",
    "colour_surface_dark": "section_alt",
}


def _normalise_hex(value):
    if not isinstance(value, str):
        return None
    value = value.strip()
    value = value if value.startswith("#") else f"#{value}"
    if re.fullmatch(r"#[0-9a-fA-F]{3}", value):
        value = "#" + "".join(c * 2 for c in value[1:])
    return value.lower() if re.fullmatch(r"#[0-9a-fA-F]{6}", value) else None


def palette_fields(theme: dict) -> dict:
    """The new fields for a pre-palette theme: colour_<role> for each colour it sets, and palette_version."""
    fields = {}
    for legacy_field, role in LEGACY_PALETTE_FIELDS.items():
        value = _normalise_hex(theme.get(legacy_field))
        if value and f"colour_{role}" not in fields:
            fields[f"colour_{role}"] = value
    fields["palette_version"] = PALETTE_VERSION
    return fields


def needs_migration(theme) -> bool:
    return isinstance(theme, dict) and int(theme.get("palette_version") or 0) < PALETTE_VERSION


def _scan(table, filter_expr):
    kwargs = {"FilterExpression": filter_expr}
    while True:
        resp = table.scan(**kwargs)
        yield from resp.get("Items", [])
        if not resp.get("LastEvaluatedKey"):
            return
        kwargs["ExclusiveStartKey"] = resp["LastEvaluatedKey"]


def migrate_theme_records(table, *, dry_run: bool, counts: dict):
    """THEME# records: the palette fields are top-level attributes."""
    for item in _scan(table, Attr("PK").begins_with("THEME#")):
        if not needs_migration(item):
            counts["skipped"] += 1
            continue
        fields = palette_fields(item)
        names = {f"#{k}": k for k in fields}
        values = {f":{k}": v for k, v in fields.items()}
        update = "SET " + ", ".join(f"#{k} = :{k}" for k in fields)
        print(f"[{'DRYRUN' if dry_run else 'APPLY'}] {table.name} {item['PK']}: {fields}")
        if dry_run:
            counts["updated"] += 1
            continue
        try:
            table.update_item(
                Key={"PK": item["PK"], "SK": item["SK"]},
                UpdateExpression=update,
                ConditionExpression="attribute_not_exists(palette_version) OR palette_version < :v2",
                ExpressionAttributeNames=names,
                ExpressionAttributeValues={**values, ":v2": PALETTE_VERSION},
            )
            counts["updated"] += 1
        except table.meta.client.exceptions.ConditionalCheckFailedException:
            print(f"[SKIP] {item['PK']}: already migrated")
            counts["skipped"] += 1
        except Exception as e:
            print(f"[FAIL] {item['PK']}: {e}")
            counts["failed"] += 1


def migrate_event_themes(table, *, dry_run: bool, counts: dict):
    """EVENT# records: the palette fields go inside the event's theme map, without touching its other keys."""
    filter_expr = Attr("PK").begins_with("EVENT#") & Attr("SK").begins_with("EVENT#") & Attr("theme").exists()
    for item in _scan(table, filter_expr):
        theme = item.get("theme")
        if not needs_migration(theme):
            counts["skipped"] += 1
            continue
        fields = palette_fields(theme)
        names = {"#theme": "theme", **{f"#{k}": k for k in fields}}
        values = {f":{k}": v for k, v in fields.items()}
        update = "SET " + ", ".join(f"#theme.#{k} = :{k}" for k in fields)
        print(f"[{'DRYRUN' if dry_run else 'APPLY'}] {table.name} {item['PK']} theme: {fields}")
        if dry_run:
            counts["updated"] += 1
            continue
        try:
            table.update_item(
                Key={"PK": item["PK"], "SK": item["SK"]},
                UpdateExpression=update,
                ConditionExpression="attribute_exists(#theme) AND (attribute_not_exists(#theme.#palette_version) OR #theme.#palette_version < :v2)",
                ExpressionAttributeNames=names,
                ExpressionAttributeValues={**values, ":v2": PALETTE_VERSION},
            )
            counts["updated"] += 1
        except table.meta.client.exceptions.ConditionalCheckFailedException:
            print(f"[SKIP] {item['PK']}: already migrated")
            counts["skipped"] += 1
        except Exception as e:
            print(f"[FAIL] {item['PK']}: {e}")
            counts["failed"] += 1


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--stage", required=True, help="preview or prod: tables are <stage>-org-<org> and <stage>-core-danceengine")
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--organisation", help="One organisation slug")
    target.add_argument("--all-orgs", action="store_true", help="Every <stage>-org-* table")
    parser.add_argument("--core", action="store_true", help="Also migrate the THEME# copies in the core table")
    parser.add_argument("--region", default="eu-west-1")
    parser.add_argument("--profile", default=None, help="AWS profile name")
    parser.add_argument("--apply", action="store_true", help="Actually write changes (default is dry-run)")
    args = parser.parse_args()

    session = boto3.Session(profile_name=args.profile, region_name=args.region) if args.profile else boto3.Session(region_name=args.region)
    dynamodb = session.resource("dynamodb")
    dry_run = not args.apply

    prefix = f"{args.stage}-org-"
    if args.all_orgs:
        table_names = []
        for page in session.client("dynamodb").get_paginator("list_tables").paginate():
            table_names += [name for name in page["TableNames"] if name.startswith(prefix)]
    else:
        table_names = [f"{prefix}{args.organisation}"]

    print(f"Mode: {'DRY-RUN' if dry_run else 'APPLY'}")
    counts = {"updated": 0, "skipped": 0, "failed": 0}
    for name in table_names:
        table = dynamodb.Table(name)
        migrate_theme_records(table, dry_run=dry_run, counts=counts)
        migrate_event_themes(table, dry_run=dry_run, counts=counts)

    if args.core:
        core = dynamodb.Table(f"{args.stage}-core-danceengine")
        migrate_theme_records(core, dry_run=dry_run, counts=counts)

    print("\nDone.")
    print(f"{'Would update' if dry_run else 'Updated'}: {counts['updated']}")
    print(f"Skipped: {counts['skipped']}")
    print(f"Failed: {counts['failed']}")


if __name__ == "__main__":
    main()
