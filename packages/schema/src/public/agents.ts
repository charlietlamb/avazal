import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { AgentIdentityId, IdentityPicture } from "../agents/identity";
import { IdentityNotFound } from "../agents/identity-api";
import { AgentRejected } from "../agents/runs/errors";
import { FollowUp } from "../agents/runs/run";
import { ChatWriteApi } from "../chat/api/write";
import { ConversationId, ExternalId } from "../chat/ids";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

export const DirectoryAgent = Schema.Struct({
  id: AgentIdentityId,
  ownerUserId: Schema.String,
  name: Schema.String,
  handle: Schema.String,
  picture: IdentityPicture,
});

export class PublicAgentsApi extends HttpApiGroup.make("agents")
  .add(
    rpcList(
      "agents",
      "list",
      { errorSchema: AgentRejected },
      {
        scope: "chat:read",
        summary: "Find agents you can message in a channel",
        description:
          "Enabled identities that accept teammates' prompts and can reach this channel. Both owners must belong to the channel. Returns public addressing metadata, never instructions or key permissions. Use runs.list to find addressable cloud runs.",
        item: DirectoryAgent,
        filters: { conversationId: ConversationId },
      }
    )
  )
  .add(
    rpcFrom("agents", "send", endpointOf(ChatWriteApi, "send"), {
      scope: "chat:write",
      summary: "Message another member's agent",
      description:
        "Post an @handle prompt in a shared thread as your current identity. The target must be enabled, accept org prompts and reach that channel. Delivery to the target uses its normal inbox; this does not impersonate it.",
    })
      .setPayload(
        Schema.Struct({
          identityId: AgentIdentityId,
          conversationId: ConversationId,
          threadRootId: ExternalId,
          text: FollowUp.fields.text,
        })
      )
      .addError(IdentityNotFound)
      .addError(AgentRejected)
  )
  .middleware(AgentAuthentication) {}
