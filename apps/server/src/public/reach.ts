import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { reaches } from "@avazal/schema/agents/identity";
import { AgentRejected } from "@avazal/schema/agents/runs/errors";
import type { RunDraft } from "@avazal/schema/agents/runs/run";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { Effect, Option } from "effect";

const denied = () =>
  new AgentRejected({
    reason: "rejected",
    message:
      "That source is outside this agent's reach or is no longer available.",
  });

export const requireChannel = (
  member: Member,
  conversationId: ConversationId
) =>
  Effect.gen(function* () {
    if (!reaches(member.agent?.identity?.reach, conversationId)) {
      return yield* denied();
    }
    const lookups = yield* ChatLookups;
    const viewer = yield* lookups.conversationViewer(member, conversationId);
    if (Option.isNone(viewer) || viewer.value.preview) {
      return yield* denied();
    }
    return viewer.value;
  }).pipe(Effect.withSpan("PublicReach.requireChannel"));

export const requireRunSource = (member: Member, draft: RunDraft) =>
  Effect.gen(function* () {
    if (draft.source._tag !== "ChatThread") {
      if (draft.bound || member.agent?.identity?.reach._tag === "Channels") {
        return yield* denied();
      }
      return;
    }
    const source = draft.source;
    const viewer = yield* requireChannel(member, source.conversationId);
    const lookups = yield* ChatLookups;
    const root = yield* lookups.message(
      viewer.accountId,
      source.conversationId,
      source.threadRootId
    );
    if (Option.isNone(root) || root.value.deletedAt !== null) {
      return yield* denied();
    }
  }).pipe(Effect.withSpan("PublicReach.requireRunSource"));
