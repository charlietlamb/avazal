import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { LaterKey, SavedSource } from "@avazal/schema/chat/messages/saved";
import type { SlackSavedChange } from "@avazal/schema/desktop/slack/slack-personal-requests";
import type { LaterPatch } from "@/chat/later/later-cache";

export type LaterRequest =
  | { readonly kind: "save"; readonly message: ChatMessage }
  | {
      readonly kind: "set";
      readonly key: LaterKey;
      readonly owner: SavedSource | null;
      readonly patch: LaterPatch;
    }
  | {
      readonly kind: "remove";
      readonly key: LaterKey;
      readonly owner: SavedSource | null;
    };

const patchChanges = (patch: LaterPatch): SlackSavedChange[] => [
  ...(patch.state === undefined
    ? []
    : [{ _tag: "Move" as const, state: patch.state }]),
  ...(patch.remindAt === undefined
    ? []
    : [{ _tag: "Remind" as const, at: patch.remindAt }]),
];

/* New saves go to Slack too; edits only touch Slack when Slack owns the item. */
export const slackSavedChanges = (
  request: LaterRequest
): readonly SlackSavedChange[] => {
  if (request.kind === "save") {
    return [{ _tag: "Add" }];
  }
  if (request.owner !== "slack") {
    return [];
  }
  return request.kind === "remove"
    ? [{ _tag: "Remove" }]
    : patchChanges(request.patch);
};
