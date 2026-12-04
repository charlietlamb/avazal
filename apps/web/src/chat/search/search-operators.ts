import { normaliseLookup } from "@avazal/contracts/search/text";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  type DateOperator,
  type DaySpan,
  daySpan,
  daySpanKey,
  narrowSpan,
  periodOf,
} from "@/chat/search/search-dates";
import { isDatePreset, type SearchFilters } from "@/chat/search/search-filters";

const TOKEN = /-?"[^"]*"?|\S+/g;
const OPERATOR = /^(from|in|on|during|after|before):(.+)$/i;
const NAME_JOINS = /[\s._-]+/g;
const LEADING_AT = /^@/;
const LEADING_HASH = /^#/;
const CHANNEL_KINDS: ReadonlySet<string> = new Set(["channel", "private"]);

export interface SearchPlaces {
  readonly conversations: Iterable<Conversation>;
  readonly me: ExternalId | null;
  readonly members: Iterable<Member>;
  readonly now: Date;
}

export interface LiftedSearch {
  readonly filters: SearchFilters;
  readonly query: string;
}

const compact = (value: string) =>
  normaliseLookup(value).replace(NAME_JOINS, "");

const firstName = (member: Member) => compact(member.name.split(" ")[0] ?? "");

const findMember = (raw: string, places: SearchPlaces): ExternalId | null => {
  const wanted = compact(raw.replace(LEADING_AT, ""));
  if (wanted === "me") {
    return places.me;
  }
  const people = [...places.members].filter((member) => !member.deleted);
  const exact = people.find(
    (member) =>
      compact(member.name) === wanted ||
      (member.displayName !== null && compact(member.displayName) === wanted)
  );
  if (exact !== undefined) {
    return exact.externalId;
  }
  const byFirst = people.filter((member) => firstName(member) === wanted);
  return byFirst.length === 1 ? (byFirst[0]?.externalId ?? null) : null;
};

const findPlace = (
  raw: string,
  places: SearchPlaces
): ConversationId | null => {
  const conversations = [...places.conversations];
  if (raw.startsWith("@")) {
    const member = findMember(raw, places);
    return (
      conversations.find(
        (conversation) =>
          conversation.kind === "dm" && conversation.dmMemberId === member
      )?.id ?? null
    );
  }
  const wanted = normaliseLookup(raw.replace(LEADING_HASH, ""));
  return (
    conversations.find(
      (conversation) =>
        CHANNEL_KINDS.has(conversation.kind) &&
        conversation.name !== null &&
        normaliseLookup(conversation.name) === wanted
    )?.id ?? null
  );
};

const startSpan = (filters: SearchFilters): DaySpan =>
  filters.date === null || isDatePreset(filters.date)
    ? { first: null, last: null }
    : daySpan(filters.date);

export const liftSearchOperators = (
  raw: string,
  filters: SearchFilters,
  places: SearchPlaces
): LiftedSearch => {
  const kept: string[] = [];
  let next = filters;
  let span: DaySpan | null = null;
  for (const [token] of raw.matchAll(TOKEN)) {
    const match = OPERATOR.exec(token);
    const name = match?.[1]?.toLowerCase();
    const value = match?.[2] ?? "";
    if (name === "from") {
      const from = findMember(value, places);
      if (from !== null) {
        next = { ...next, from };
        continue;
      }
    } else if (name === "in") {
      const place = findPlace(value, places);
      if (place !== null) {
        next = { ...next, in: place };
        continue;
      }
    } else if (name !== undefined) {
      const period = periodOf(value, places.now);
      if (period !== null) {
        span = narrowSpan(
          span ?? startSpan(filters),
          name as DateOperator,
          period
        );
        continue;
      }
    }
    kept.push(token);
  }
  return {
    query: kept.join(" "),
    filters: span === null ? next : { ...next, date: daySpanKey(span) },
  };
};
