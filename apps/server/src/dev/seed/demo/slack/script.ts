import {
  type BoardMessage,
  type BoardReaction,
  id,
  say,
  withReplies,
} from "@avazal/fixtures/chat-board-builders";
import { MEMBERS } from "@avazal/fixtures/story";
import type {
  Attachment,
  ChatFile,
} from "@avazal/schema/chat/messages/message";
import { AUTHORS, type AuthorKey, type PersonKey } from "./authors";
import { richOf } from "./rich";
import { workdayAt } from "./time";

type Reaction = readonly [emoji: string, ...people: PersonKey[]];

type Reply = readonly [
  afterMinutes: number,
  author: AuthorKey,
  text: string,
  reactions?: readonly Reaction[],
];

interface Extra {
  readonly attachments?: readonly Attachment[];
  readonly edited?: number;
  readonly files?: readonly ChatFile[];
  readonly pin?: true;
  readonly replies?: readonly Reply[];
  readonly rx?: readonly Reaction[];
}

export type Entry = readonly [
  workdaysAgo: number,
  time: string,
  author: AuthorKey,
  text: string,
  extra?: Extra,
];

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const REPLY_LAG = 13 * SECOND;

const reactionsOf = (
  reactions: readonly Reaction[] = []
): readonly BoardReaction[] =>
  reactions.map(([emoji, ...people]) => ({
    emoji,
    memberIds: people.map((person) => id(MEMBERS[person])),
  }));

const uniqueAt = (taken: Set<number>, at: number, step: number) => {
  let candidate = at;
  while (taken.has(candidate)) {
    candidate += step;
  }
  taken.add(candidate);
  return new Date(candidate);
};

const threadSpan = (replies: readonly Reply[] = []) =>
  Math.max(0, ...replies.map(([after]) => after)) * MINUTE + REPLY_LAG;

export const messagesOf = (
  now: Date,
  entries: readonly Entry[]
): readonly BoardMessage[] => {
  const taken = new Set<number>();
  const latest = now.getTime() - MINUTE;
  return entries.flatMap(([back, time, author, text, extra = {}], index) => {
    const wanted = workdayAt(now, back, time, (index * 29 + 7) % 60);
    const at = uniqueAt(
      taken,
      Math.min(wanted.getTime(), latest - threadSpan(extra.replies)),
      -SECOND
    );
    const root = say(at, AUTHORS[author], richOf(text), {
      attachments: extra.attachments,
      files: extra.files,
      pinned: extra.pin === true,
      reactions: reactionsOf(extra.rx),
      editedAt:
        extra.edited === undefined
          ? undefined
          : new Date(at.getTime() + extra.edited * MINUTE),
    });
    if (extra.replies === undefined) {
      return [root];
    }
    return withReplies(
      root,
      extra.replies.map(([after, replyAuthor, replyText, rx]) =>
        say(
          uniqueAt(taken, at.getTime() + after * MINUTE + REPLY_LAG, SECOND),
          AUTHORS[replyAuthor],
          richOf(replyText),
          { rootAt: at, reactions: reactionsOf(rx) }
        )
      )
    );
  });
};
