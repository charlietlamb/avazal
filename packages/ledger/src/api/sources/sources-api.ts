import { HttpApiGroup } from "@effect/platform";
import {
  GithubAppActive,
  KindUnsupported,
  MappingUnsupported,
  ProviderNotConfigured,
  ProviderUnreachable,
  SlackReinstallRequired,
  SourceDisconnected,
  SourceNotFound,
  SourceNotRemovable,
  SourceQuotaReached,
} from "../../intake/intake-errors";
import { AdminRequired, CredentialRefused } from "../../schema/api-errors";
import { CursorRejected } from "../../schema/errors";
import { Page } from "../../schema/page";
import {
  ChooseForbidden,
  NotChoosable,
} from "../../sources/slack/targets/choice";
import { operation } from "../operation";
import {
  Connecting,
  ConnectSource,
  DisconnectSource,
  CreatedSource,
  CreateSource,
  DeliveriesQuery,
  DeliveryView,
  SetTargets,
  SourceCatalog,
  SourceList,
  SourceRef,
  SourcesQuery,
  SourceView,
  SourceWithSecret,
  TargetPage,
  TargetsQuery,
  UpdateSource,
} from "./sources-schema";

const ADMIN_SESSION =
  "Only an organization admin, signed in to the Avazal web app, can call this.";

const reading = <const R extends string, const A extends string>(
  resource: R,
  action: A,
  summary: string,
  description: string
) =>
  operation(resource, action, {
    summary,
    description,
    scope: "ledger:read",
    risk: "read",
  });

const managing = <const R extends string, const A extends string>(
  resource: R,
  action: A,
  summary: string,
  description: string,
  personOnly = false
) =>
  operation(resource, action, {
    summary,
    description,
    scope: personOnly ? null : "ledger:write",
    risk: "inApp",
    askFirst: true,
    personOnly,
  });

export class SourcesApi extends HttpApiGroup.make("sources")
  .add(
    reading(
      "sources",
      "catalog",
      "List source kinds",
      "Every kind of source: `webhook`, `github`, `slack` and `linear`. `connects` lists the ways this server can add one (`oauth` through sources.connect, `webhook` through sources.create; empty when the provider isn't set up), and `target` what its targets are called (channel, repo or team)."
    ).addSuccess(SourceCatalog)
  )
  .add(
    reading(
      "sources",
      "list",
      "List sources",
      "Every source in this organization, including Slack, GitHub App and Linear connections, optionally filtered by `kind` and `status`."
    )
      .setPayload(SourcesQuery)
      .addSuccess(SourceList)
  )
  .add(
    reading(
      "sources",
      "get",
      "Get a source",
      "One source by id: the common fields plus one object named after its kind. `webhook` has the endpoint and mapped fields, `github` has `via: app` (installation, account, repositories, scope) or `via: webhook` (endpoint), `slack` the workspace and `linear` the Linear organization."
    )
      .setPayload(SourceRef)
      .addSuccess(SourceView)
      .addError(SourceNotFound)
  )
  .add(
    managing(
      "sources",
      "connect",
      "Connect a source",
      `Starts signing in to Slack, GitHub or Linear and returns the \`url\` the person opens to grant access. Pass \`id\` to reconnect an existing GitHub connection or to connect to an existing Slack source's workspace. Slack connects your own account, or with \`organization\` the organization's bot, which only admins can. ${ADMIN_SESSION}`,
      true
    )
      .setPayload(ConnectSource)
      .addSuccess(Connecting)
      .addError(SourceNotFound)
      .addError(AdminRequired)
      .addError(ProviderNotConfigured)
      .addError(KindUnsupported)
  )
  .add(
    managing(
      "sources",
      "create",
      "Create a source",
      "A webhook source (`kind: webhook`, or `github` for a manually added GitHub webhook) with its own signing secret. The secret is shown once."
    )
      .setPayload(CreateSource)
      .addSuccess(CreatedSource, { status: 201 })
      .addError(SourceQuotaReached)
      .addError(SourceNotFound)
      .addError(MappingUnsupported)
      .addError(GithubAppActive)
  )
  .add(
    managing(
      "sources",
      "update",
      "Update a source",
      `Renames a source, turns it on or off, changes a webhook's mapping, or sets a GitHub App connection's \`scope\`. Setting \`scope\` is for organization admins in the Avazal web app.`
    )
      .setPayload(UpdateSource)
      .addSuccess(SourceView)
      .addError(SourceNotFound)
      .addError(MappingUnsupported)
      .addError(GithubAppActive)
      .addError(SlackReinstallRequired)
      .addError(KindUnsupported)
      .addError(AdminRequired)
      .addError(SourceDisconnected)
  )
  .add(
    managing(
      "sources",
      "disconnect",
      "Disconnect a source",
      `Revokes Avazal's access to a GitHub App or Linear connection and stops recording. Everything it recorded stays. For Slack it removes your own connection, or with \`organization\` the organization's bot connection. ${ADMIN_SESSION}`,
      true
    )
      .setPayload(DisconnectSource)
      .addSuccess(DisconnectSource)
      .addError(SourceNotFound)
      .addError(AdminRequired)
      .addError(KindUnsupported)
  )
  .add(
    managing(
      "sources",
      "remove",
      "Remove a source",
      "Deletes a webhook source with its signing secret, queued deliveries and every event it recorded, and destroys its keys. Only its creator or an organization admin can, and it can't be undone. Slack, GitHub App and Linear connections are disconnected instead."
    )
      .setPayload(SourceRef)
      .addSuccess(SourceRef)
      .addError(SourceNotFound)
      .addError(SourceNotRemovable)
      .addError(AdminRequired)
  )
  .add(
    managing(
      "sources",
      "rotateSecret",
      "Rotate a source's secret",
      "A new signing secret for a webhook source, shown once. The old one keeps working for 24 hours."
    )
      .setPayload(SourceRef)
      .addSuccess(SourceWithSecret)
      .addError(SourceNotFound)
      .addError(KindUnsupported)
  )
  .addError(CredentialRefused) {}

export class TargetsApi extends HttpApiGroup.make("targets")
  .add(
    reading(
      "targets",
      "list",
      "List a source's targets",
      "The Slack channels, GitHub repos or Linear teams a source can record, with `recorded` for the ones it does. Slack pages with `nextCursor`; GitHub and Linear return everything at once."
    )
      .setPayload(TargetsQuery)
      .addSuccess(TargetPage)
      .addError(SourceNotFound)
      .addError(AdminRequired)
      .addError(KindUnsupported)
      .addError(ProviderUnreachable)
  )
  .add(
    managing(
      "targets",
      "set",
      "Choose a source's targets",
      "Replaces the set of channels, repos or teams a source records with `ids`. Stopped targets keep what they recorded. GitHub and Linear need an organization admin in the Avazal web app; Slack records channels you are in, or with `organization` public channels an admin picks for the organization."
    )
      .setPayload(SetTargets)
      .addSuccess(SetTargets)
      .addError(SourceNotFound)
      .addError(KindUnsupported)
      .addError(AdminRequired)
      .addError(ChooseForbidden)
      .addError(NotChoosable)
      .addError(SourceDisconnected)
      .addError(ProviderUnreachable)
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
