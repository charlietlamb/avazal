import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ViewableSharesApi } from "../api/viewables";
import { describedId } from "../ids/prefixed-id";
import { ViewableKey } from "../refs/viewable-share";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom } from "./rpc";

const ShareRef = Schema.Struct({
  viewableId: describedId(
    ViewableKey,
    "What to share: canvas_<Slack file id> for a canvas (the source.remoteId from documents_get), todo_<Slack file id>_<record id> for a Slack List item (the list's file id and the item's id from lists_get), or the aart_ id returned by runs_artifact."
  ),
});

const PUBLIC_PAGE =
  "Anyone with the link /share/<token> on the Avazal web app can view it without signing in.";

export class PublicSharesApi extends HttpApiGroup.make("shares")
  .add(
    rpcFrom("shares", "get", endpointOf(ViewableSharesApi, "share"), {
      scope: "documents:read",
      risk: "read",
      summary: "Read a public link",
      description: `Whether a canvas, Slack List item or artifact has a public link, and who turned it on. null when it is not shared. ${PUBLIC_PAGE}`,
    }).setPayload(ShareRef)
  )
  .add(
    rpcFrom("shares", "enable", endpointOf(ViewableSharesApi, "enableShare"), {
      scope: "documents:write",
      risk: "outward",
      summary: "Turn on a public link",
      description: `Creates a public link to a canvas, Slack List item or artifact, or returns the existing one. ${PUBLIC_PAGE}`,
    }).setPayload(ShareRef)
  )
  .add(
    rpcFrom(
      "shares",
      "disable",
      endpointOf(ViewableSharesApi, "disableShare"),
      {
        scope: "documents:write",
        risk: "outward",
        summary: "Turn off a public link",
        description:
          "Stops the public link from shares_enable working. Turning it on again makes a new link.",
      }
    ).setPayload(ShareRef)
  )
  .middleware(AgentAuthentication) {}
