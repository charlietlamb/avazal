import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import {
  type BoardConversation,
  by,
  chatFile,
  clockOf,
  conversation,
  id,
  plain,
  readThrough,
  say,
  withReplies,
} from "./chat-board-builders";

export const MEDIA_CHANNEL = "media-wall";

const MEDIA_MESSAGES = 30;
const AUTHORS = ["U0MAYA", "U0DANIEL", "U0PRIYA"];
const SHAPES = [
  { width: 1440, height: 900 },
  { width: 900, height: 1200 },
  { width: 1200, height: 1200 },
];

const image = (key: string, shape: number): ChatFile =>
  chatFile(`F0MEDIA${key}`, `capture-${key.toLowerCase()}.png`, {
    mimeType: "image/png",
    size: 10_521,
    imageSize: SHAPES[shape % SHAPES.length] ?? null,
  });

const filesAt = (index: number): readonly ChatFile[] => {
  if (index % 5 === 0 || index % 5 === 3) {
    return [image(String(index), index)];
  }
  if (index % 5 === 2) {
    return Array.from({ length: 2 + (index % 3) }, (_, tile) =>
      image(`${index}X${tile}`, tile)
    );
  }
  return [];
};

export const mediaConversation = (
  now: Date,
  memberIds: readonly ExternalId[]
): BoardConversation => {
  const clock = clockOf(now);
  const minutesAgo = (index: number) =>
    clock.minutesAgo((MEDIA_MESSAGES - index) * 3);
  const messages = Array.from({ length: MEDIA_MESSAGES }, (_, index) =>
    say(
      minutesAgo(index),
      by(AUTHORS[index % AUTHORS.length] ?? "U0MAYA"),
      plain(`Media update ${index}: latest captures from the Harbor review`),
      { files: filesAt(index) }
    )
  );
  const rootAt = minutesAgo(MEDIA_MESSAGES - 4);
  const thread = withReplies(
    say(rootAt, by("U0PRIYA"), plain("Thread with screenshots"), {
      files: [image("ROOT", 0)],
    }),
    [1, 2, 3].map((reply) =>
      say(
        new Date(rootAt.getTime() + reply * 1000),
        by(AUTHORS[reply % AUTHORS.length] ?? "U0MAYA"),
        plain(`Reply ${reply} with a capture`),
        { files: [image(`REPLY${reply}`, reply)], rootAt }
      )
    )
  );
  const all = [...messages, ...thread];
  return conversation(
    { externalId: id("C0MEDIA"), kind: "channel", name: MEDIA_CHANNEL },
    {
      memberIds,
      lastReadId: readThrough(all, minutesAgo(MEDIA_MESSAGES - 2)),
      messages: all,
    }
  );
};
