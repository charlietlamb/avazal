# Provision Autumn user entities for selected organizations

The application checks organization access first, then adds a user's entity-specific grants. A missing entity does not remove organization access: the organization feature result remains the fallback. Provisioning creates identity records only, not per-user grants; it never attaches plans, changes existing entities or grants features.

## Billing precaution

**Creating an entity automatically increments usage of its entity-type feature.** If that feature has pricing, adding users can change billing. Before applying, configure and verify an **unpriced, non-consumable entity type**, for example `users` (`type: metered`, `consumable: false` in API version 2.6.0). Do not reuse priced `seats`. The command requires an explicit `--feature` and validates its non-consumable type, then lists all plan versions (including archived plans) and refuses any non-null price on that feature, including zero-price configurations. Malformed or unavailable catalog responses fail closed. Customer-specific pricing overrides still require review before applying; a catalog check cannot prove the absence of bespoke overrides. It does not create features or customers.

## Run

Use the intended environment's database and Autumn key (`DATABASE_URL`, `AUTUMN_SECRET_KEY`, optionally `AUTUMN_API_URL`), supplied through the normal secret runner. Do not put secrets in command arguments. Run from `apps/server`:

```bash
bun run billing:create-user-entities autumn avazal --feature=users
bun run billing:create-user-entities autumn avazal --feature=users --apply
```

The first command is a read-only dry run. It queries organization memberships and names from the database, checks Autumn for each member, and reports `preserved` or `would-create`. Only `--apply` creates records. Organization IDs match exactly; names match the complete name case-insensitively. Duplicate selectors are deduplicated. Empty, unmatched, ambiguous and unknown-option selections fail before any writes. There is no implicit all-organizations mode. Prefer unique organization IDs.

Each member maps to `customerId = organization.id`, `entityId = user.id`, with the user's current name on creation. Existing entities, even with another entity-type feature or name, are preserved unchanged. Users in multiple selected organizations receive separate entities under each customer. Organizations with no members create nothing.

## Safety and recovery

Before creating, the command GETs `/v1/customers/{customer_id}/entities/{entity_id}`. Only a 404 with `code: entity_not_found` permits creation; missing customers, authorization failures, malformed responses and other failures stop the run. Creation POSTs `/v1/customers/{customer_id}/entities` with `{ id, name, feature_id }` only. A second GET must confirm the entity exists before reporting `created`. Entity operations use the legacy REST contract, matching application entitlement existence checks. Only feature/catalog validation uses documented RPC calls with `x-api-version: 2.6.0`. HTTP operations have a 10-second timeout; database queries are bounded to 30 seconds. No creation requests are automatically retried.

A failed run can have partially completed earlier members. Inspect Autumn, then rerun the same selectors: existing identities will be preserved. A timeout or concurrent create may have succeeded remotely even if the command failed; rerun to reconcile by read-only entity GET rather than blindly repeating a POST. Run one provisioning process per organization at a time. This is an explicit membership snapshot, not an automatic join hook or deletion sync. Creating entities alone does not enable early-access features; grant those separately in Autumn. No live accounts were provisioned while implementing this command.

## API references

Verified the embedded OpenAPI blocks returned by `curl -Ls` for the current official markdown pages:

- Official [v1.2 OpenAPI](https://raw.githubusercontent.com/useautumn/docs/main/mintlify/api/openapi-1.2.0.yml) and [v2.0 OpenAPI](https://raw.githubusercontent.com/useautumn/docs/main/mintlify/api/openapi-2.0.0.yml): base URL `/v1`, entity GET `/customers/{customer_id}/entities/{entity_id}`, creation POST `/customers/{customer_id}/entities` with `{ id, feature_id, name }`. These are the entity routes used here and by application existence checks.
- Current [Get Entity](https://docs.useautumn.com/api-reference/entities/getEntity.md) and [Create Entity](https://docs.useautumn.com/api-reference/entities/createEntity.md) markdown instead document RPC routes. They were verified but are intentionally not used for entity operations to preserve the agreed legacy integration contract.
- [Get Feature](https://docs.useautumn.com/api-reference/features/getFeature.md): `POST /v1/features.get`, body `feature_id`; `metered` plus `consumable: false` identifies allocated non-consumable features.
- [List Plans](https://docs.useautumn.com/api-reference/plans/listPlans.md): `POST /v1/plans.list`, options `include_archived` and `all_versions`; inspect each plan item's `feature_id` and nullable `price`.

The feature/catalog RPC contracts document API version `2.6.0`; that version is explicitly scoped to those validation requests, not entity REST operations. This does not change the application's existing `/v1/check` integration. Autumn's [entity documentation](https://docs.useautumn.com/documentation/customers/feature-entities) explains that creation increments the associated feature's usage and can affect charges. The selected organizations are `autumn` and `avazal`; provisioning their live accounts remains a separate explicit operation.
