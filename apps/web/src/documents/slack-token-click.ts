import { readSlackToken, type SlackToken } from "@/documents/slack-tokens";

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

interface TokenClick {
  readonly altKey: boolean;
  readonly button: number;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly preventDefault: () => void;
  readonly shiftKey: boolean;
  readonly target: EventTarget | null;
}

const tokenAt = (target: EventTarget | null) => {
  const element = target as Partial<Element> | null;
  const chip =
    typeof element?.closest === "function"
      ? element.closest<HTMLElement>(TOKEN_SELECTOR)
      : null;
  return chip?.dataset.slackToken ?? null;
};

export const openSlackTokenOnClick =
  (open: (target: SlackTokenTarget) => boolean) => (event: TokenClick) => {
    const raw = tokenAt(event.target);
    const plain =
      event.button === 0 &&
      !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
    const target = raw === null ? null : slackTokenTarget(readSlackToken(raw));
    if (target !== null && plain && open(target)) {
      event.preventDefault();
      return true;
    }
    return false;
  };
