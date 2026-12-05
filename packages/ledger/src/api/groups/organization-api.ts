import { HttpApiGroup } from "@effect/platform";
import { ConnectedApps, Members, OrgSettings } from "../../schema/settings";
import { Usage } from "../../schema/usage";
import { operation } from "../operation";

export class MembersApi extends HttpApiGroup.make("members").add(
  operation("members", "list", {
    summary: "List members",
    description:
      "The organization's members with their person id and role. Invite and change roles in Workspace settings.",
    scope: "ledger:read",
    risk: "read",
  }).addSuccess(Members)
) {}

export class SettingsApi extends HttpApiGroup.make("settings").add(
  operation("settings", "get", {
    summary: "Get organization settings",
    description:
      "The organization's name and logo, with your role and person id.",
    scope: "ledger:read",
    risk: "read",
  }).addSuccess(OrgSettings)
) {}

export class AppsApi extends HttpApiGroup.make("apps").add(
  operation("apps", "list", {
    summary: "List connected apps",
    description:
      "MCP clients you connected to the ledger through OAuth, with the scopes you granted.",
    scope: null,
    risk: "read",
    personOnly: true,
  }).addSuccess(ConnectedApps)
) {}

export class UsageApi extends HttpApiGroup.make("usage").add(
  operation("usage", "get", {
    summary: "Get usage",
    description:
      "Metered usage for the organization over the last 30 days, per meter.",
    scope: "ledger:read",
    risk: "read",
  }).addSuccess(Usage)
) {}
