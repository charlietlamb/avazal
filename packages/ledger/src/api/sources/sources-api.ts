import { HttpApiGroup } from "@effect/platform";
import {
  GithubAppActive,
  GithubManualRetired,
  MappingUnsupported,
  SourceNotFound,
  SourceQuotaReached,
} from "../../intake/intake-errors";
import { CredentialRefused } from "../../schema/api-errors";
import { CursorRejected } from "../../schema/errors";
import { Page } from "../../schema/page";
import { operation } from "../operation";
import {
  CreateSource,
  DeliveriesQuery,
  DeliveryView,
  SourceCatalog,
  SourceList,
  SourceRef,
  SourceView,
  SourceWithSecret,
  UpdateSource,
} from "./sources-schema";

const reading = <const A extends string>(
  action: A,
  summary: string,
  description: string
) =>
  operation("sources", action, {
    summary,
    description,
    scope: "ledger:read",
    risk: "read",
  });

const managing = <const A extends string>(
  action: A,
  summary: string,
  description: string
) =>
  operation("sources", action, {
    summary,
    description,
    scope: "ledger:write",
    risk: "inApp",
    askFirst: true,
  });

export class SourcesApi extends HttpApiGroup.make("sources")
  .add(
    managing(
      "create",
      "Create a source",
      "A webhook source with its own signing secret. The secret is shown once."
    )
      .setPayload(CreateSource)
      .addSuccess(SourceWithSecret, { status: 201 })
      .addError(SourceQuotaReached)
      .addError(SourceNotFound)
      .addError(MappingUnsupported)
      .addError(GithubAppActive)
  )
  .add(
    reading(
      "list",
      "List sources",
      "Every source in this organization."
    ).addSuccess(SourceList)
  )
  .add(
    reading(
      "catalog",
      "List source kinds",
      "The kinds of source this ledger can record."
    ).addSuccess(SourceCatalog)
  )
  .add(
    reading("get", "Get a source", "One source by id.")
      .setPayload(SourceRef)
      .addSuccess(SourceView)
      .addError(SourceNotFound)
  )
  .add(
    managing(
      "update",
      "Update a source",
      "Renames a source, turns it on or off, or changes its mapping. Permanently retires a manual GitHub webhook without hiding its history."
    )
      .setPayload(UpdateSource)
      .addSuccess(SourceView)
      .addError(SourceNotFound)
      .addError(MappingUnsupported)
      .addError(GithubAppActive)
      .addError(GithubManualRetired)
  )
  .add(
    managing(
      "rotateSecret",
      "Rotate a source's secret",
      "A new signing secret, shown once. The old one keeps working for 24 hours."
    )
      .setPayload(SourceRef)
      .addSuccess(SourceWithSecret)
      .addError(SourceNotFound)
  )
  .addError(CredentialRefused) {}

export class DeliveriesApi extends HttpApiGroup.make("deliveries")
  .add(
    operation("deliveries", "list", {
      summary: "List deliveries",
      description:
        "A source's deliveries, newest first, with what each became.",
      scope: "ledger:read",
      risk: "read",
      paginated: true,
    })
      .setPayload(DeliveriesQuery)
      .addSuccess(Page(DeliveryView))
      .addError(SourceNotFound)
      .addError(CursorRejected)
  )
  .addError(CredentialRefused) {}
