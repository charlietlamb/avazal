import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";

export const OLDER_PAGE = 100;

const sortsBefore = (left: ChatMessage, right: ChatMessage) => {
  const delta = left.sentAt.getTime() - right.sentAt.getTime();
  return delta < 0 || (delta === 0 && left.id < right.id);
};

const withMembers = (
  kept: readonly Member[],
  added: readonly Member[]
): readonly Member[] => {
  const addedIds = new Set(added.map((member) => member.externalId));
  return [
    ...kept.filter((member) => !addedIds.has(member.externalId)),
    ...added,
  ];
};

export const withOlder = (
  window: MessagePage,
  before: ExternalId,
  older: MessagePage
): MessagePage => {
  const first = window.messages[0];
  if (first === undefined || first.id !== before) {
    return window;
  }
  return {
    ...window,
    messages: [
      ...older.messages.filter((message) => sortsBefore(message, first)),
      ...window.messages,
    ],
    members: withMembers(window.members, older.members),
    hasOlder: older.hasOlder,
    backfilling: older.backfilling,
    historyCut: older.historyCut,
  };
};

export const withLatest = (
  window: MessagePage | undefined,
  latest: MessagePage
): MessagePage => {
  const start = latest.messages[0];
  if (window === undefined || start === undefined) {
    return latest;
  }
  const kept = window.messages.filter((message) => sortsBefore(message, start));
  const reachesLatest = kept.length < window.messages.length;
  if (kept.length === 0 || !reachesLatest) {
    return latest;
  }
  return {
    ...latest,
    messages: [...kept, ...latest.messages],
    members: withMembers(window.members, latest.members),
    hasOlder: window.hasOlder,
    backfilling: window.backfilling,
    historyCut: window.historyCut,
  };
};
