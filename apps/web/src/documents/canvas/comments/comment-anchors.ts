const LABELLED_LINK = /<[^|>]*\|([^>]*)>/g;
const SLACK_TOKEN = /<[^>]*>/g;
const EMOJI_CODE = /:[a-z0-9_+'-]+:/gi;
const NOT_WORD = /[^\p{L}\p{N}]/gu;
const PARTIAL_MIN = 8;

/* Slack's comment root carries the section's mrkdwn text; letters and digits are what it shares with the rendered block. */
export const anchorKey = (text: string) =>
  text
    .replace(LABELLED_LINK, "$1")
    .replace(SLACK_TOKEN, "")
    .replace(EMOJI_CODE, "")
    .toLowerCase()
    .replace(NOT_WORD, "");

const MENTION = /<@([A-Z0-9]+)>/g;

export const readableQuote = (
  text: string,
  nameOf: (memberId: string) => string
) =>
  text
    .replace(LABELLED_LINK, "$1")
    .replace(MENTION, (_, memberId: string) => `@${nameOf(memberId)}`)
    .replace(SLACK_TOKEN, "");

export interface AnchorCandidate<A> {
  readonly key: string;
  readonly value: A;
}

export const anchorFor = <A>(
  text: string,
  candidates: readonly AnchorCandidate<A>[]
): A | undefined => {
  const key = anchorKey(text);
  if (key === "") {
    return;
  }
  const exact = candidates.find((candidate) => candidate.key === key);
  if (exact !== undefined || key.length < PARTIAL_MIN) {
    return exact?.value;
  }
  return candidates
    .filter((candidate) => candidate.key.includes(key))
    .sort((left, right) => left.key.length - right.key.length)[0]?.value;
};
