import {
  type BoardConversation,
  type BoardReaction,
  by,
  chatFile,
  conversation,
  id,
  say,
  tsOf,
  withReplies,
} from "@avazal/fixtures/chat-board-builders";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { scrollAttachments, scrollContent } from "./bulk";

const HEAVY_CHANNEL = "heavy-20k";
const HEAVY_MESSAGES = 20_000;
const SPACING_MS = 30_000;
const GROUP = 3;
const UNREAD = 40;
const AUTHORS = ["U0MAYA", "U0DANIEL", "U0PRIYA", "U0SARAH", "U0TOM"];
const EMOJI = ["eyes", "white_check_mark", "tada", "rocket", "fire", "100"];

const authorAt = (index: number) =>
  AUTHORS[Math.floor(index / GROUP) % AUTHORS.length] ?? "U0MAYA";

const reactionsAt = (
  index: number,
  members: readonly ExternalId[]
): readonly BoardReaction[] =>
  index % 3 === 0
    ? EMOJI.slice(0, 1 + (index % EMOJI.length)).map((emoji, slot) => ({
        emoji,
        memberIds: members.slice(0, 1 + ((index + slot) % members.length)),
      }))
    : [];

const filesAt = (index: number): readonly ChatFile[] =>
  index % 13 === 4
    ? [
        chatFile(`F0HEAVY${index}`, `capture-${index}.png`, {
          mimeType: "image/png",
          size: 10_521,
          imageSize: { width: 1440, height: 900 },
        }),
      ]
    : [];

export const heavyConversation = (
  now: Date,
  members: readonly ExternalId[]
): BoardConversation => {
  const start = now.getTime() - HEAVY_MESSAGES * SPACING_MS;
  const at = (index: number, offsetMs = 0) =>
    new Date(start + index * SPACING_MS + offsetMs);
  const messages = Array.from({ length: HEAVY_MESSAGES }, (_, index) => {
    const message = say(at(index), by(authorAt(index)), scrollContent(index), {
      attachments: scrollAttachments(index),
      files: filesAt(index),
      reactions: reactionsAt(index, members),
    });
    return index % 17 === 8
      ? withReplies(
          message,
          [1, 2, 3].map((reply) =>
            say(
              at(index, reply * 1000),
              by(authorAt(index + reply * GROUP)),
              scrollContent(index + reply),
              { rootAt: at(index) }
            )
          )
        )
      : [message];
  }).flat();
  return conversation(
    { externalId: id("C0HEAVY"), kind: "channel", name: HEAVY_CHANNEL },
    {
      memberIds: members,
      lastReadId: tsOf(at(HEAVY_MESSAGES - UNREAD)),
      messages,
    }
  );
};
