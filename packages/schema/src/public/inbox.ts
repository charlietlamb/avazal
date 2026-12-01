import { HttpApiGroup } from "@effect/platform";
import { IdentityNotFound } from "../agents/identity-api";
import { InboxPage, InboxRequest } from "../agents/inbox";
import { AgentAuthentication } from "./agent-authentication";
import { rpc } from "./rpc";

export class PublicInboxApi extends HttpApiGroup.make("inbox")
  .add(
    rpc("inbox", "next", {
      scope: "messages:read",
      risk: "read",
      summary: "Wait for chat prompts",
      description:
        "Returns chat messages that mention this key's identity by @handle or by name, oldest first. This is not email; read email with conversations_list. Waits up to waitSeconds when none are waiting. Pass the returned cursor on the next call to acknowledge what you have seen, and answer each prompt with messages_create in its conversationId and threadRootId. Fails with IdentityNotFound when the key has no identity; set one in Settings → Agents → Identities.",
    })
      .setPayload(InboxRequest)
      .addSuccess(InboxPage)
      .addError(IdentityNotFound)
  )
  .middleware(AgentAuthentication) {}
