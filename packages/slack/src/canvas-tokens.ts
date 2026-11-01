export const SLACK_TOKEN =
  /<(?:[@#][A-Z0-9]+|!(?:here|channel|everyone)|!(?:subteam|date)\^[^<>|\n]+)(?:\|[^<>\n]*)?>|!\[\]\((?:[@#][A-Z0-9]+|slack_date:\d{4}-\d{2}-\d{2})\)/g;

const MASK_START = String.fromCodePoint(0x29_fc);
const MASK_FILL = String.fromCodePoint(0xe0_01);
const MASK_END = String.fromCodePoint(0x29_fd);
const MASK_SOURCE = `${MASK_START}(\\d+)${MASK_FILL}*${MASK_END}`;

export const MASKED_TOKEN = new RegExp(MASK_SOURCE, "g");
export const MASKED_TOKEN_PARTS = new RegExp(MASK_SOURCE);

export interface MaskedTokens {
  readonly masked: string;
  readonly tokens: readonly string[];
}

export const maskSlackTokens = (markdown: string): MaskedTokens => {
  const tokens: string[] = [];
  if (markdown.includes(MASK_START)) {
    return { masked: markdown, tokens };
  }
  const masked = markdown.replace(SLACK_TOKEN, (raw) => {
    const index = String(tokens.push(raw) - 1);
    const fill = MASK_FILL.repeat(Math.max(0, raw.length - index.length - 2));
    return `${MASK_START}${index}${fill}${MASK_END}`;
  });
  return { masked, tokens };
};

export const compactMaskedTokens = (masked: string): string =>
  masked.replace(MASKED_TOKEN, `${MASK_START}$1${MASK_END}`);

export const maskedTokenIndexes = (value: string): number[] =>
  [...value.matchAll(MASKED_TOKEN)].map((match) => Number(match[1]));

export const restoreSlackTokens = (
  value: string,
  tokens: readonly string[]
): string =>
  value.replace(
    MASKED_TOKEN,
    (_, index: string) => tokens[Number(index)] ?? ""
  );

export interface SlackTokenParts {
  readonly label: string | undefined;
  readonly target: string;
}

export const slackTokenParts = (raw: string): SlackTokenParts => {
  if (raw.startsWith("![](")) {
    return { target: raw.slice(4, -1), label: undefined };
  }
  const content = raw.slice(1, -1);
  const bar = content.indexOf("|");
  return bar === -1
    ? { target: content, label: undefined }
    : { target: content.slice(0, bar), label: content.slice(bar + 1) };
};

const MENTION = /^[@#]/;

export const slackTokenIdentity = (raw: string): string => {
  const { target, label } = slackTokenParts(raw);
  return MENTION.test(target) || label === undefined
    ? target
    : `${target}|${label}`;
};

export const isMentionToken = (raw: string): boolean =>
  MENTION.test(slackTokenParts(raw).target);

const SLACK_DATE = /^slack_date:/;

export const isSlackDateToken = (raw: string): boolean =>
  SLACK_DATE.test(slackTokenParts(raw).target);

export const isSubteamToken = (raw: string): boolean =>
  slackTokenParts(raw).target.startsWith("!subteam^");

export const slackEditToken = (raw: string): string =>
  raw.startsWith("![](") && isMentionToken(raw)
    ? `<${slackTokenParts(raw).target}>`
    : raw;
