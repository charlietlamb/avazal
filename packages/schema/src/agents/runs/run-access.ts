import { Schema } from "effect";
import { ConversationId, ExternalId } from "../../chat/ids";
import { type Persona, picturePath } from "../identity";
import { HARNESS_INFO } from "./catalog";
import { HarnessId } from "./harness";

export const RunGrant = Schema.Struct({
  runId: Schema.NonEmptyTrimmedString,
  harness: HarnessId,
  conversationId: ConversationId,
  threadRootId: ExternalId,
});
export type RunGrant = typeof RunGrant.Type;

export const RUN_KEY_PATHS: ReadonlySet<string> = new Set([
  "/v1/me.get",
  "/v1/messages.replies",
]);

export const insideRun = (
  grant: RunGrant | undefined,
  conversationId: ConversationId,
  threadRootId: string | undefined
) =>
  grant === undefined ||
  (grant.conversationId === conversationId &&
    grant.threadRootId === threadRootId);

export const runPersona = (harness: HarnessId, origin: string): Persona => {
  const info = HARNESS_INFO[harness];
  return {
    name: info.name,
    handle: harness,
    avatarUrl: new URL(picturePath(info.picture), origin).href,
    instructions: "",
  };
};
