import {
  readSlackToken,
  type SlackToken,
} from "@/documents/slack/slack-tokens";
import {
  closestAt,
  isPlainClick,
  type PlainClickEvent,
} from "@/lib/input/plain-click";

export type SlackTokenTarget =
  | { readonly kind: "member"; readonly id: string }
  | { readonly kind: "channel"; readonly id: string };

const TOKEN_SELECTOR = "[data-slack-token]";

const slackTokenTarget = (token: SlackToken): SlackTokenTarget | null =>
  token.kind === "member" || token.kind === "channel"
    ? { kind: token.kind, id: token.id }
    : null;

export const slackTokenLinkData = (
  token: SlackToken
): Readonly<Record<string, string>> => {
  const target = slackTokenTarget(token);
  if (target === null) {
    return {};
  }
  return target.kind === "member"
    ? { "data-member-link": target.id }
    : { "data-channel-link": target.id };
};

type TokenClick = PlainClickEvent & { readonly preventDefault: () => void };

const tokenAt = (target: EventTarget | null) =>
  closestAt<HTMLElement>(target, TOKEN_SELECTOR)?.dataset.slackToken ?? null;

export const openSlackTokenOnClick =
  (open: (target: SlackTokenTarget) => boolean) => (event: TokenClick) => {
    const raw = tokenAt(event.target);
    const plain = isPlainClick(event);
    const target = raw === null ? null : slackTokenTarget(readSlackToken(raw));
    if (target !== null && plain && open(target)) {
      event.preventDefault();
      return true;
    }
    return false;
  };
