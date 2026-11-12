import type {
  IdentityAudience,
  IdentityReach,
} from "@avazal/schema/agents/identity";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";

export interface PromptTarget {
  readonly handle: string;
  readonly name: string;
}

export interface InboxTarget extends PromptTarget {
  readonly audience: IdentityAudience;
  readonly reach: IdentityReach;
}

const escapeRegex = (value: string) =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

const callsFor = (target: PromptTarget) => {
  const handle = escapeRegex(target.handle);
  const name = escapeRegex(target.name);
  return [
    new RegExp(`(^|\\s)@${handle}\\b[,:]?\\s*`, "i"),
    new RegExp(`^(${handle}|${name})[,:]\\s*`, "i"),
  ];
};

const isOwn = (message: ChatMessage, target: PromptTarget) =>
  message.author._tag === "App" && message.author.name === target.name;

export const promptOf = (
  message: ChatMessage,
  text: string,
  target: PromptTarget
): string | null => {
  if (message.deletedAt !== null || isOwn(message, target)) {
    return null;
  }
  const call = callsFor(target).find((pattern) => pattern.test(text));
  if (call === undefined) {
    return null;
  }
  const prompt = text.replace(call, " ").trim();
  return prompt === "" ? null : prompt;
};

export const heardFrom = (
  message: ChatMessage,
  audience: IdentityAudience,
  ownerId: ExternalId
) =>
  audience === "org" ||
  (message.author._tag === "Member" && message.author.memberId === ownerId);
