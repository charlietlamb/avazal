import type { Conversation, Member } from "@avazal/schema/chat/chat";

export interface ConfirmCopy {
  readonly confirmLabel: string;
  readonly description: string;
  readonly title: string;
}

const alsoIn = (provider: string | null, sentence: string) =>
  provider === null ? "" : ` ${sentence.replace("{provider}", provider)}`;

export const leaveCopy = (
  conversation: Pick<Conversation, "kind" | "name">,
  provider: string | null
): ConfirmCopy => ({
  title: `Leave #${conversation.name ?? "channel"}?`,
  description: `${
    conversation.kind === "private"
      ? "It's private, so you'll need someone to add you back."
      : "You can join it again from Browse channels."
  }${alsoIn(provider, "You also leave it in {provider}.")}`,
  confirmLabel: "Leave channel",
});

export const archiveCopy = (
  conversation: Pick<Conversation, "name">
): ConfirmCopy => ({
  title: `Archive #${conversation.name ?? "channel"}?`,
  description:
    "Nobody can post in it. Members can still read and search it, and anyone can unarchive it later.",
  confirmLabel: "Archive channel",
});

export const makePrivateCopy = (
  conversation: Pick<Conversation, "name">
): ConfirmCopy => ({
  title: `Make #${conversation.name ?? "channel"} private?`,
  description:
    "Only members can find and read it, and its history stays with them. Only an admin can make it public again.",
  confirmLabel: "Make private",
});

export const unarchiveCopy = (
  conversation: Pick<Conversation, "name">,
  provider: string | null
): ConfirmCopy => ({
  title: `Unarchive #${conversation.name ?? "channel"}?`,
  description: `Members can post in it again.${alsoIn(
    provider,
    "{provider} posts that you unarchived it."
  )}`,
  confirmLabel: "Unarchive channel",
});

export const kickCopy = (
  conversation: Pick<Conversation, "name">,
  member: Pick<Member, "name">,
  provider: string | null
): ConfirmCopy => ({
  title: `Remove ${member.name} from #${conversation.name ?? "channel"}?`,
  description: `They won't be able to see it again unless someone adds them back.${alsoIn(
    provider,
    "{provider} posts that they were removed."
  )}`,
  confirmLabel: "Remove",
});
