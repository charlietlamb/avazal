import { Either } from "effect";
import type { ReplyFacts } from "./reply-facts";

export const REPLY_MAX = 600;

const INTERNAL_HOSTS: readonly string[] = ["github.com", "linear.app"];

const LINK =
  /\b(?:https?:\/\/|www\.)[^\s<>"')]+|\b(?:[\w-]+\.)*(?:github\.com|linear\.app)\b[^\s<>"')]*/gi;

const SCHEME = /^https?:\/\//i;

const TRAILING_DOTS = /\.+$/;

const hostOf = (link: string) =>
  (
    URL.parse(SCHEME.test(link) ? link : `https://${link}`)?.hostname ?? ""
  ).replace(TRAILING_DOTS, "");

const isInternal = (host: string) =>
  INTERNAL_HOSTS.some(
    (internal) => host === internal || host.endsWith(`.${internal}`)
  );

export const internalLinks = (body: string) =>
  (body.match(LINK) ?? []).filter((link) => isInternal(hostOf(link)));

export type ReplyRule = "empty" | "too_long" | "internal_link";

export const checkReply = (
  body: string,
  facts: Pick<ReplyFacts, "shared">
): Either.Either<string, ReplyRule> => {
  const text = body.trim();
  if (text === "") {
    return Either.left("empty");
  }
  if (text.length > REPLY_MAX) {
    return Either.left("too_long");
  }
  if (facts.shared && internalLinks(text).length > 0) {
    return Either.left("internal_link");
  }
  return Either.right(text);
};
