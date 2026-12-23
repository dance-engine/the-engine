# Todo

## Saving a theme can report "Version conflict" after the colours have been saved

**Where:** `update_organisation` in `functions/functions/organisation/lambda_organisation.py`, and the theme page in
`apps/core/app/theme/pageClient.tsx`.

### What happens

`PUT /{org}/settings` with a theme writes two records to the organisation's table, one after the other:

1. The theme (`THEME#<org>`), which has no version, so it isn't checked for conflicts.
2. The organisation (`ORG#<org>`), which is refused if the version sent is older than the one stored.

If the second is refused, the first isn't undone. For example:

1. Someone opens the theme page, which loads the organisation at version 5.
2. The organisation's settings are saved in another tab, making it version 6.
3. They change a colour and save, sending version 5.
4. The colours are written, then the organisation is refused, and the API returns a 409.

As a result:

- The page says the save failed, but the new colours are in the organisation's table.
- Colours someone else saved in the meantime are overwritten, which the version check should prevent.
- `organisation.updated` isn't sent, so the core table keeps the old colours until the next successful save. Pages that
  read the organisation's own table show the new ones, and the main events page shows the old ones.

### Why

The theme page only edits colours, but the API can't save a theme by itself: it takes a whole organisation (`name` is
required) with the theme inside. So the theme page sends back the name, logo, status, Stripe account and so on as they
were when it loaded. This also means:

- Changing a colour can conflict with an unrelated edit, such as a new description.
- If a super admin changes `account_id` while someone who isn't one has the theme page open, that person's next theme
  save is refused with a 403 about the Stripe account.

### To do

- [ ] **Step 1: write both records in one transaction** (API only, small). Either both save or neither does.
  - `transact_upsert` in `functions/_pydantic/dynamodb.py` may do this. Check first that it can remove colours sent as
    null and leave unsent fields alone, as the theme's `upsert(..., explicit_fields_only=True)` does now.
  - Keep returning a 409 for a version conflict.
  - Test that a conflict leaves the stored theme unchanged and sends no event.
  - Unrelated edits will still conflict, and the 403 above can still happen. Step 2 fixes those.
- [ ] **Step 2: give themes their own endpoint**, e.g. `PUT /{org}/theme` (agree with the team first).
  - Add a version to the theme record, and decide how existing themes without one are handled.
  - Change the theme page to send only the theme and its version.
  - Make sure a theme save still updates the core table. The sync skips the copy if core's organisation record has a
    later `updated_at`, so a save that only changes the theme needs its own check.
  - Keep accepting a theme in `/settings` until nothing sends one that way.

## Deleting an organisation returns an error after its stack removal has started

**Where:** `mark_organisation_offboarding` in `functions/privileged/organisations/lambda_organisations.py`, and `Status`
in `functions/_pydantic/models/organisation_models.py`. Found by reading the code, not by running a delete.

### What happens

`POST /organisations/{organisationId}/delete-stack` asks CloudFormation to delete the organisation's stack, then marks
the organisation as offboarding in the core table. The second part uses `Status.offboarding`, which doesn't exist, so:

- The API returns a 500, although the stack is already being deleted.
- The organisation isn't marked as offboarding, so it keeps its old status while it's being removed.
- Trying again during the deletion gives another 500, because that path marks it as offboarding too.

Once the stack has gone, the organisation should still be marked as archived, as that status does exist.

### Why

`offboarding` is in the frontend's list (`packages/schemas/src/organisationSchema.ts`) and used by the delete code, but
it's missing from the backend's `Status`. The error isn't caught where the status is set, because `Status.offboarding`
is read before `set_organisation_status` and its `try` are reached.

### To do

- [ ] Add `offboarding` to the organisation status in the API's model definitions, then regenerate the Python models and
      `openapi.json` (don't edit either by hand).
- [ ] Test that a delete returns a 202 and marks the organisation as offboarding, including when the deletion is already
      in progress.
- [ ] Check for organisations whose deletion was started but whose status in core was never updated.
