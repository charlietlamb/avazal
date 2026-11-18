import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatArrived } from "@avazal/schema/chat/live-events";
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

const bySent = (left: ChatMessage, right: ChatMessage) =>
  sortsBefore(left, right) ? -1 : 1;

export const withArrived = (
  window: MessagePage,
  arrived: ChatArrived
): MessagePage => {
  const first = window.messages[0];
  const shown = new Set(window.messages.map((message) => message.id));
  const fits = arrived.messages.filter(
    (message) =>
      shown.has(message.id) ||
      (!window.hasNewer &&
        (first === undefined || !sortsBefore(message, first)))
  );
  if (fits.length === 0) {
    return window;
  }
  const replaced = new Set(fits.map((message) => message.id));
  return {
    ...window,
    messages: [
      ...window.messages.filter((message) => !replaced.has(message.id)),
      ...fits,
    ].toSorted(bySent),
    members: withMembers(window.members, arrived.members),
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
