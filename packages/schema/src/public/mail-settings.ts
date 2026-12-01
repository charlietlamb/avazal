import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ComposeApi } from "../api/mail/compose";
import { DraftsApi } from "../api/mail/drafts";
import { MailSettingsApi } from "../api/mail/settings";
import { AiSettings } from "../mail/ai";
import { ConnectedMailbox } from "../mail/settings";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

export class PublicMailboxesApi extends HttpApiGroup.make("mailboxes")
  .add(
    rpcList("mailboxes", "list", endpointOf(MailSettingsApi, "mailboxes"), {
      scope: "mail:read",
      risk: "read",
      summary: "List connected mailboxes",
      description:
        "Lists the email accounts you connected to Avazal, with their address and sync status. Each item's id is the accountId drafts_create and mailboxes_senders take.",
      item: ConnectedMailbox,
    })
  )
  .add(
    rpcFrom("mailboxes", "senders", endpointOf(ComposeApi, "senders"), {
      scope: "mail:read",
      risk: "read",
      summary: "List the addresses you can send from",
      description:
        "Lists a mailbox's send-as aliases with their signatures, default first. accountId is an id from mailboxes_list and defaults to your primary mailbox. Pass an alias's email as from in drafts_create or drafts_update.",
    }).setPayload(
      Schema.Struct({
        accountId: Schema.optional(
          Schema.String.annotations({
            description: "A connected mailbox, the id from mailboxes_list.",
          })
        ),
      })
    )
  )
  .middleware(AgentAuthentication) {}

export class PublicDraftingApi extends HttpApiGroup.make("drafting")
  .add(
    rpcFrom("drafting", "get", endpointOf(DraftsApi, "settings"), {
      scope: "mail:read",
      risk: "read",
      summary: "Read reply drafting settings",
      description:
        "Says whether Avazal drafts email replies for you, and the instructions it follows when it does.",
    })
  )
  .add(
    rpcFrom("drafting", "update", endpointOf(DraftsApi, "updateSettings"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Change reply drafting settings",
      description:
        "Turns Avazal's reply drafts on or off with draftsEnabled, and replaces the instructions it follows, up to 2,000 characters. Pass both fields.",
    }).setPayload(AiSettings)
  )
  .middleware(AgentAuthentication) {}
