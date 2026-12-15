"""
Copy one event (the event, its location, items and passes) from one stage's org table to another,
keeping the same ksuids. Dry run unless --write is given.

  python copy_event.py --from preview --to prod                # new event on prod: dry run
  python copy_event.py --from preview --to prod --write
  python copy_event.py --from prod --to preview --overwrite    # bring prod's changes back to preview
  python copy_event.py --from prod --to preview --overwrite --write

Each environment has its own Stripe account and its own sales, so on the way:
  - Records the target doesn't have yet: Stripe ids are dropped and items and passes become draft,
    so "Set Live" in the target's admin creates their Stripe products there (the event keeps its
    status unless --event-draft). Sales counters start at 0, remaining_capacity at capacity.
  - Records the target already has (only with --overwrite, never on prod): everything is taken from
    the source except the target's own Stripe ids, item/pass status and sales counters, which are kept.
    A record whose prices changed keeps the target's old Stripe price: it's listed so you can re-save it.
  - updated_at is set to now.
Records only the target has are listed and left alone. Before writing, the target's current records
are saved to a JSON file next to this script's working directory. Everything is written in one
transaction, each record only if it hasn't changed since it was read.
"""

import argparse
import collections
import datetime
import json
import sys

import boto3

COUNTERS = ("number_sold", "reserved", "remaining_capacity")
PRICES = ("primary_price", "secondary_price", "tertiary_price")
STAGES = ("preview", "prod")

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("--from", dest="source", choices=STAGES, required=True)
parser.add_argument("--to", dest="target", choices=STAGES, required=True)
parser.add_argument("--event", default="3NTHxHDeMx5kznAAOQ8kueATQ6N")
parser.add_argument("--org", default="demo")
parser.add_argument("--region", default="eu-west-1")
parser.add_argument("--overwrite", action="store_true", help="update records the target already has (not on prod)")
parser.add_argument("--event-draft", action="store_true", help="make a newly copied event draft too")
parser.add_argument("--write", action="store_true", help="actually write (default is a dry run)")
args = parser.parse_args()
if args.source == args.target:
    sys.exit("--from and --to are the same.")
if args.overwrite and args.target == "prod":
    sys.exit("--overwrite isn't allowed on prod.")

source_table = f"{args.source}-org-{args.org}"
target_table = f"{args.target}-org-{args.org}"
db = boto3.client("dynamodb", region_name=args.region)


def records(table: str) -> dict[tuple[str, str], dict]:
    """Every record whose key mentions the event (the event itself and everything under it), by key."""
    found, start = {}, None
    while True:
        page = db.scan(
            TableName=table,
            FilterExpression="contains(PK, :e) OR contains(SK, :e)",
            ExpressionAttributeValues={":e": {"S": args.event}},
            **({"ExclusiveStartKey": start} if start else {}),
        )
        found.update({(r["PK"]["S"], r["SK"]["S"]): r for r in page["Items"]})
        start = page.get("LastEvaluatedKey")
        if not start:
            return found


def kind(record: dict) -> str:
    return record["PK"]["S"].split("#")[0]


def stripe_fields(record: dict) -> dict:
    return {k: v for k, v in record.items() if k.startswith("stripe_")}


now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
source = records(source_table)
if not any(kind(r) == "EVENT" for r in source.values()):
    sys.exit(f"No event {args.event} in {source_table}.")
target = records(target_table)
# A record with no name is a stub (e.g. left by a counter update): it's replaced, not kept.
real = {key for key, r in target.items() if "name" in r}

puts, changes, stale_prices = [], collections.Counter(), []
for key, record in source.items():
    copy = {k: v for k, v in record.items() if not k.startswith("stripe_")}
    if "updated_at" in copy:
        copy["updated_at"] = {"S": now}
    existing = target.get(key) if key in real else None
    if existing is None:
        if kind(record) in ("ITEM", "BUNDLE") or (kind(record) == "EVENT" and args.event_draft):
            if "status" in copy:
                copy["status"] = {"S": "draft"}
        for counter in ("number_sold", "reserved"):
            if counter in copy:
                copy[counter] = {"N": "0"}
        if "remaining_capacity" in copy and "capacity" in copy:
            copy["remaining_capacity"] = copy["capacity"]
        changes["new"] += 1
    else:
        if not args.overwrite:
            continue
        copy.update(stripe_fields(existing))
        for field in COUNTERS:
            if field in existing:
                copy[field] = existing[field]
            else:
                copy.pop(field, None)
        if kind(record) in ("ITEM", "BUNDLE") and "status" in existing:
            copy["status"] = existing["status"]
        if any(copy.get(p) != existing.get(p) for p in PRICES) and stripe_fields(existing):
            stale_prices.append(f"{kind(record)} {record.get('name', {}).get('S')} ({key[0]})")
        differing = sorted(f for f in set(copy) | set(existing) if f != "updated_at" and copy.get(f) != existing.get(f))
        if not differing:
            continue
        changes["updated"] += 1
        print(f"  update {kind(record)} {record.get('name', {}).get('S')}: {', '.join(differing)}")
    puts.append((key, copy, existing))

blocked = [key for key in source if key in real and not args.overwrite]
only_target = [key for key in real if key not in source]

event = source[next(k for k in source if kind(source[k]) == "EVENT")]
print(f"{'WRITING' if args.write else 'DRY RUN'}: {source_table} -> {target_table}")
print(f"Event: {event.get('name', {}).get('S')} ({args.event})")
print(f"Source records: {dict(collections.Counter(kind(r) for r in source.values()))}")
print(f"To write: {changes['new']} new, {changes['updated']} updated")
for key, copy, existing in puts:
    if existing is None:
        print(f"  new {kind(copy)} {copy.get('name', {}).get('S')} (status {copy.get('status', {}).get('S')})")
if only_target:
    print(f"Only on {target_table} (left alone): {len(only_target)}")
    for key in only_target:
        print("  ", kind(target[key]), target[key].get("name", {}).get("S"), key[0])
if stale_prices:
    print("Prices changed but the target keeps its old Stripe price (re-save these in the admin):")
    for line in stale_prices:
        print("  ", line)
if blocked:
    print(f"{len(blocked)} record(s) already on {target_table}:")
    for key in blocked:
        print("  exists:", key)
    sys.exit("Stopping: the target already has this event. Use --overwrite to update it. Nothing written.")
if not puts:
    sys.exit("Nothing to write.")

if not args.write:
    print("\nNothing written. Run again with --write to copy.")
    sys.exit(0)

if len(puts) > 100:
    sys.exit("More than 100 records: too many for one transaction. Nothing written.")
backup = f"{target_table}-{args.event}-{now.replace(':', '')}.json"
with open(backup, "w") as f:
    json.dump(list(target.values()), f, indent=1)
print(f"Backed up {len(target)} target records to {backup}")


def put(copy: dict, existing: dict | None) -> dict:
    if existing is None:
        # Only where there's nothing, or a nameless stub.
        condition = {
            "ConditionExpression": "attribute_not_exists(PK) OR attribute_not_exists(#name)",
            "ExpressionAttributeNames": {"#name": "name"},
        }
    elif "updated_at" in existing:
        # Only if nobody has changed it since it was read.
        condition = {
            "ConditionExpression": "#updated = :updated",
            "ExpressionAttributeNames": {"#updated": "updated_at"},
            "ExpressionAttributeValues": {":updated": existing["updated_at"]},
        }
    else:
        condition = {}
    return {"Put": {"TableName": target_table, "Item": copy, **condition}}


try:
    db.transact_write_items(TransactItems=[put(copy, existing) for _, copy, existing in puts])
except db.exceptions.TransactionCanceledException as error:
    reasons = error.response.get("CancellationReasons", [])
    failed = [puts[i][0][0] for i, r in enumerate(reasons) if r.get("Code") not in (None, "None")]
    sys.exit(f"Nothing written: the transaction was refused for {json.dumps(failed)}")
print(f"\nWritten: {len(puts)} records to {target_table}.")
