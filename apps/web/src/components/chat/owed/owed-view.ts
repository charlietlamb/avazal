import type {
  OwedGroup,
  OwedItem,
  OwedReason,
} from "@avazal/schema/assistant/owed";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Option, Schema } from "effect";
import type { Speaker } from "@/chat/directory/chat-directory";
import type { ChatView } from "@/chat/view/chat-view";
import { firstName } from "@/mail/compose/recipients/addresses";

export interface OwedSection {
  readonly group: OwedGroup;
  readonly items: readonly OwedItem[];
  readonly label: string;
}

const SECTIONS: readonly Omit<OwedSection, "items">[] = [
  { group: "yours", label: "Yours" },
  { group: "customers", label: "Customers waiting" },
];

const REASON_NOTE: Readonly<Record<OwedReason, string>> = {
  direct: "asked you",
  thread: "in your thread",
  customer: "customer",
};

const conversationId = Schema.decodeUnknownOption(ConversationId);
const externalId = Schema.decodeUnknownOption(ExternalId);

export const owedSections = (
  items: readonly OwedItem[]
): readonly OwedSection[] =>
  SECTIONS.map((section) => ({
    ...section,
    items: items.filter((item) => item.group === section.group),
  })).filter((section) => section.items.length > 0);

export const owedNote = (item: OwedItem) =>
  item.claimedBy === undefined
    ? REASON_NOTE[item.reason]
    : `Claimed by ${firstName(item.claimedBy.name)}`;

export const claimable = (item: OwedItem) => item.claimedBy === undefined;

export const owedKey = ({ ref }: OwedItem) => `${ref.conversationId}:${ref.id}`;

export const owedSpeaker = ({ author }: OwedItem): Speaker => ({
  id: author.memberId ?? author.name,
  name: author.name,
  imageUrl: null,
  emoji: null,
  isApp: false,
});

export const owedTarget = ({
  ref,
  threadId,
}: OwedItem): Extract<ChatView, { kind: "conversation" }> | null =>
  Option.match(
    Option.all([conversationId(ref.conversationId), externalId(ref.id)]),
    {
      onNone: () => null,
      onSome: ([conversation, messageId]) => ({
        kind: "conversation",
        conversationId: conversation,
        threadId: Option.getOrNull(
          Option.flatMap(Option.fromNullable(threadId), externalId)
        ),
        messageId,
      }),
    }
  );
