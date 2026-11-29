import type {
  BroadcastRange,
  Inline,
} from "@avazal/schema/chat/messages/rich-text";
import { toId } from "../ids";
import { text } from "../rich-text/rich-text-inline";
import { epochSecondsToDate, isValidDate } from "../ts";

const ENTITY = /&(amp|lt|gt);/g;
const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
};
const EPOCH = /^\d+$/;

export const decodeEntities = (value: string): string =>
  value.replace(ENTITY, (_, name: string) => ENTITIES[name] ?? "");

const BROADCASTS: Readonly<Record<string, BroadcastRange>> = {
  "!here": "here",
  "!channel": "channel",
  "!everyone": "everyone",
};

interface Angle {
  readonly label: string | undefined;
  readonly target: string;
}

const fallbackText = ({ label, target }: Angle): Inline =>
  text(decodeEntities(label ?? target));

const idInline =
  (make: (id: NonNullable<ReturnType<typeof toId>>) => Inline) =>
  (angle: Angle, value: string): Inline => {
    const externalId = toId(value);
    return externalId === null ? fallbackText(angle) : make(externalId);
  };

const member = idInline((memberId) => ({ _tag: "MemberMention", memberId }));
const channel = idInline((conversationExternalId) => ({
  _tag: "ConversationMention",
  conversationExternalId,
}));
const group = idInline((groupId) => ({ _tag: "GroupMention", groupId }));

const date = (angle: Angle): Inline => {
  const [, epoch = "", format = ""] = angle.target.split("^");
  const at = epochSecondsToDate(EPOCH.test(epoch) ? Number(epoch) : Number.NaN);
  if (!isValidDate(at)) {
    return fallbackText(angle);
  }
  return {
    _tag: "Date",
    at,
    format,
    fallback: decodeEntities(angle.label ?? at.toISOString()),
  };
};

const link = ({ label, target }: Angle): Inline =>
  label === undefined
    ? { _tag: "Link", url: decodeEntities(target) }
    : {
        _tag: "Link",
        url: decodeEntities(target),
        text: decodeEntities(label),
      };

const special = (angle: Angle): Inline => {
  const range = BROADCASTS[angle.target];
  if (range !== undefined) {
    return { _tag: "Broadcast", range };
  }
  if (angle.target.startsWith("!subteam^")) {
    return group(angle, angle.target.slice("!subteam^".length));
  }
  if (angle.target.startsWith("!date^")) {
    return date(angle);
  }
  return text(decodeEntities(angle.label ?? angle.target.slice(1)));
};

const BY_PREFIX: Readonly<Record<string, (angle: Angle) => Inline>> = {
  "#": (angle) => channel(angle, angle.target.slice(1)),
  "@": (angle) => member(angle, angle.target.slice(1)),
  "!": special,
};

export const angleInline = (content: string): Inline => {
  const bar = content.indexOf("|");
  const angle: Angle =
    bar === -1
      ? { target: content, label: undefined }
      : { target: content.slice(0, bar), label: content.slice(bar + 1) };
  const parse = BY_PREFIX[angle.target.charAt(0)] ?? link;
  return parse(angle);
};
