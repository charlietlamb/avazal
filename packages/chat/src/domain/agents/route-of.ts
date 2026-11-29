import type {
  AgentIdentityId,
  IdentityAudience,
} from "@avazal/schema/agents/identity";
import type {
  RoutableIdentity,
  Route,
  WakeKind,
} from "@avazal/schema/agents/route";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  blockInlines,
  type Inline,
  inlineText,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";

export type RoutedMessage = Pick<ChatMessage, "id" | "author" | "content"> & {
  readonly deletedAt?: Date | null;
  readonly thread: { readonly rootId: ExternalId } | null;
};

export interface RouteContext {
  readonly botUserId: ExternalId | null;
  readonly direct: boolean;
  readonly dmChoice: AgentIdentityId | null;
  readonly threadOwner: AgentIdentityId | null;
}

const NONE: Route = { _tag: "None" };
const ADDRESS = /^(captain=)?([a-z][a-z0-9-]*)([,:])?(?:\s+|$)/i;
const HANDLE_END = "(?![a-z0-9-])";

const escapeRegex = (value: string) =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

const textOf = (inlines: readonly Inline[]) =>
  inlines.map((inline) => inlineText(inline)).join("");

const afterBot = (
  message: RoutedMessage,
  botUserId: ExternalId | null
): string | null => {
  const isBot = (inline: Inline) =>
    inline._tag === "MemberMention" && inline.memberId === botUserId;
  const lines = message.content.blocks.map(blockInlines);
  const at = botUserId === null ? -1 : lines.findIndex((l) => l.some(isBot));
  const line = lines[at];
  if (line === undefined) {
    return null;
  }
  return [
    textOf(line.slice(line.findIndex(isBot) + 1)),
    ...lines.slice(at + 1).map(textOf),
  ]
    .join("\n")
    .trim();
};

export const matchHandle = (
  token: string,
  identities: readonly RoutableIdentity[],
  prefix: boolean
): readonly RoutableIdentity[] => {
  const wanted = token.toLowerCase();
  const exact = identities.filter(
    (identity) =>
      identity.handle === wanted || identity.name.toLowerCase() === wanted
  );
  if (exact.length > 0 || !prefix) {
    return exact;
  }
  return identities.filter(
    (identity) =>
      identity.handle.startsWith(wanted) ||
      identity.name.toLowerCase().startsWith(wanted)
  );
};

const callsFor = (identity: RoutableIdentity) => {
  const handle = escapeRegex(identity.handle);
  const name = escapeRegex(identity.name);
  return [
    new RegExp(`(^|\\s)@${handle}${HANDLE_END}[,:]?\\s*`, "i"),
    new RegExp(`^(${handle}|${name})[,:]\\s*`, "i"),
  ];
};

const typedCall = (text: string, identities: readonly RoutableIdentity[]) =>
  identities
    .flatMap((identity) =>
      callsFor(identity).flatMap((pattern) => {
        const found = pattern.exec(text);
        return found === null ? [] : [{ identity, found }];
      })
    )
    .sort(
      (a, b) =>
        a.found.index - b.found.index || b.found[0].length - a.found[0].length
    )
    .at(0);

const wake = (
  identityId: AgentIdentityId,
  prompt: string,
  kind: WakeKind,
  addressed: boolean
): Route =>
  prompt === "" ? NONE : { _tag: "Wake", identityId, prompt, kind, addressed };

const ask = (candidates: readonly RoutableIdentity[]): Route => ({
  _tag: "Ask",
  candidates: candidates.map((identity) => identity.id),
});

const botRoute = (
  rest: string,
  identities: readonly RoutableIdentity[],
  context: RouteContext
): Route => {
  const kind: WakeKind = context.direct ? "DirectMessage" : "Mention";
  const address = ADDRESS.exec(rest);
  const explicit =
    address !== null && (address[1] !== undefined || address[3] !== undefined);
  const matches =
    address === null ? [] : matchHandle(address[2] ?? "", identities, explicit);
  const [only, ...others] = matches;
  if (only !== undefined && others.length === 0) {
    return wake(only.id, rest.slice(address?.[0].length).trim(), kind, true);
  }
  if (matches.length > 1) {
    return ask(matches);
  }
  const fallback = context.threadOwner ?? context.dmChoice;
  return fallback === null ? ask(identities) : wake(fallback, rest, kind, true);
};

const isReply = (message: RoutedMessage) =>
  message.thread !== null && message.thread.rootId !== message.id;

export const routeOf = (
  message: RoutedMessage,
  identities: readonly RoutableIdentity[],
  context: RouteContext
): Route => {
  if (
    (message.deletedAt ?? null) !== null ||
    message.author._tag !== "Member" ||
    message.author.identityId !== undefined
  ) {
    return NONE;
  }
  const rest = afterBot(message, context.botUserId);
  if (rest !== null) {
    return botRoute(rest, identities, context);
  }
  const text = plainText(message.content).trim();
  const kind: WakeKind = context.direct ? "DirectMessage" : "Mention";
  const call = typedCall(text, identities);
  if (call !== undefined) {
    return wake(
      call.identity.id,
      text.replace(call.found[0], " ").trim(),
      kind,
      context.direct
    );
  }
  if (isReply(message) && context.threadOwner !== null) {
    return wake(context.threadOwner, text, "Reply", false);
  }
  if (!context.direct) {
    return NONE;
  }
  return context.dmChoice === null
    ? ask(identities)
    : wake(context.dmChoice, text, kind, true);
};

export const heardFrom = (
  message: Pick<ChatMessage, "author">,
  audience: IdentityAudience,
  ownerId: ExternalId
) =>
  audience === "org" ||
  (message.author._tag === "Member" && message.author.memberId === ownerId);
