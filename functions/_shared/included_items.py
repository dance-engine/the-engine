"""
What a bundle (pass) includes. Its `includes` are item ksuids: the event's own items (ITEM#{ksuid}/EVENT#{event})
or the organisation's (ITEM#{ksuid}/ORG#{org}), such as a t-shirt, a membership or a course. Ksuids are unique, so
the bare ksuid says which item it is; the event's item is looked for first.
"""


def included_item_sort_keys(organisation_slug: str, event_ksuid: str) -> tuple[str, str]:
    """Where an included item can be, in the order to look."""
    return f"EVENT#{event_ksuid}", f"ORG#{organisation_slug}"


def read_included_items(table, organisation_slug: str, event_ksuid: str, item_ids, consistent: bool = False) -> dict[str, dict]:
    """The stored items for these ksuids, by ksuid. Ids found in neither place are left out."""
    ids = list(dict.fromkeys(item_ids or []))
    found: dict[str, dict] = {}
    client = table.meta.client
    for sort_key in included_item_sort_keys(organisation_slug, event_ksuid):
        wanted = [item_id for item_id in ids if item_id not in found]
        for start in range(0, len(wanted), 100):  # batch_get_item takes at most 100 keys
            request = {table.name: {
                "Keys": [{"PK": f"ITEM#{item_id}", "SK": sort_key} for item_id in wanted[start:start + 100]],
                "ConsistentRead": consistent,
            }}
            while request:
                response = client.batch_get_item(RequestItems=request)
                for item in response.get("Responses", {}).get(table.name, []):
                    found[item["PK"].split("#", 1)[1]] = item
                request = response.get("UnprocessedKeys") or None
    return found
