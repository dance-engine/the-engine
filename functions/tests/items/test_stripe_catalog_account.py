"""
Publishing checks the saved Stripe ids are in the org's current Stripe account. Ids from another account
(an item moved between orgs, or an org that changed account), or deleted in Stripe, are created again.
"""
import os
import sys
from types import SimpleNamespace

import pytest

os.environ.setdefault("STAGE_NAME", "test")
os.environ.setdefault("ORG_TABLE_NAME_TEMPLATE", "test-org-org_name")
os.environ.setdefault("STRIPE_API_KEY", "sk_test_x")
os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-1")

sys.path.append(os.path.join(os.path.dirname(__file__), "..", "..", "functions", "items"))

from _pydantic.models.models_extended import ItemModel  # noqa: E402
from _shared.stripe_catalog import create_stripe_catalog  # noqa: E402


class Missing(Exception):
    code = "resource_missing"


class FakeStripe:
    """A Stripe holding the given product and price ids, in account acct_new only."""

    def __init__(self, existing=(), error=None):
        self.existing, self.error = set(existing), error
        self.products, self.prices, self.lookups = [], [], []
        self.Product = SimpleNamespace(create=self._create_product, retrieve=self._retrieve)
        self.Price = SimpleNamespace(create=self._create_price, retrieve=self._retrieve)

    def _retrieve(self, object_id, stripe_account):
        self.lookups.append((object_id, stripe_account))
        if self.error:
            raise self.error
        if stripe_account != "acct_new" or object_id not in self.existing:
            raise Missing(object_id)
        return SimpleNamespace(id=object_id)

    def _create_product(self, **kwargs):
        self.products.append(kwargs)
        return SimpleNamespace(id="prod_new")

    def _create_price(self, **kwargs):
        self.prices.append(kwargs)
        return SimpleNamespace(id=f"price_new_{len(self.prices)}")


def _published_item(**ids):
    fields = dict(ksuid="i1", name="Full pass", organisation="demo", parent_event_ksuid="e1",
                  primary_price=5000, secondary_price=6000)
    fields.update(ids)
    return ItemModel(**fields)


OLD_IDS = dict(stripe_product_id="prod_old", stripe_price_id="price_old_1",
               stripe_primary_price_id="price_old_1", stripe_secondary_price_id="price_old_2")


def _publish(item, stripe):
    return create_stripe_catalog(organisation="demo", event_id="e1", item=item, account_id="acct_new", stripe=stripe)


def test_ids_from_another_account_are_created_again():
    stripe = FakeStripe()
    item, created = _publish(_published_item(**OLD_IDS), stripe)

    assert item.stripe_product_id == "prod_new"
    assert item.stripe_primary_price_id == item.stripe_price_id == "price_new_1"
    assert item.stripe_secondary_price_id == "price_new_2"
    assert all(price["product"] == "prod_new" for price in stripe.prices)
    assert created.product_id == "prod_new" and created.price_ids == ["price_new_1", "price_new_2"]
    # Once the product is missing its prices aren't looked up: they can't be in this account either.
    assert stripe.lookups == [("prod_old", "acct_new")]


def test_ids_in_this_account_are_kept():
    stripe = FakeStripe(existing={"prod_old", "price_old_1", "price_old_2"})
    item, created = _publish(_published_item(**OLD_IDS), stripe)

    assert (item.stripe_product_id, item.stripe_primary_price_id, item.stripe_secondary_price_id) == \
        ("prod_old", "price_old_1", "price_old_2")
    assert stripe.products == stripe.prices == []
    assert created.product_id is None and created.price_ids == []


def test_a_deleted_price_is_created_on_the_existing_product():
    stripe = FakeStripe(existing={"prod_old", "price_old_1"})
    item, _ = _publish(_published_item(**OLD_IDS), stripe)

    assert item.stripe_product_id == "prod_old"
    assert item.stripe_primary_price_id == "price_old_1"
    assert item.stripe_secondary_price_id == "price_new_1"
    assert stripe.products == [] and stripe.prices[0]["product"] == "prod_old"


def test_a_new_item_is_not_looked_up():
    stripe = FakeStripe()
    item, _ = _publish(_published_item(), stripe)

    assert stripe.lookups == []
    assert item.stripe_product_id == "prod_new"


def test_other_stripe_errors_stop_the_publish():
    # e.g. Stripe unreachable: better to fail (the item goes back to draft) than go live unchecked.
    stripe = FakeStripe(error=RuntimeError("Stripe down"))
    with pytest.raises(RuntimeError):
        _publish(_published_item(**OLD_IDS), stripe)
    assert stripe.products == stripe.prices == []
