import { HttpApiGroup } from "@effect/platform";
import { IdentityNotFound } from "../agents/identity-api";
import { InboxPage, InboxRequest } from "../agents/inbox";
import { AgentAuthentication } from "./agent-authentication";
import { rpc } from "./rpc";

export class PublicInboxApi extends HttpApiGroup.make("inbox")
  .add(
    rpc("inbox", "next", {
      scope: "chat:read",
      risk: "read",
      summary: "Wait for prompts",
      description:
        "Messages that call this identity by @handle or by name, oldest first. Waits up to waitSeconds when none are waiting. Pass the returned cursor next time to acknowledge them, and reply with messages.send in threadRootId.",
    })
      .setPayload(InboxRequest)
      .addSuccess(InboxPage)
      .addError(IdentityNotFound)
  )
  .middleware(AgentAuthentication) {}
