const INLINE_CODE = /(`+)[^\n]*?\1/g;
const DOUBLE_UNDERSCORE = /(?<![\\\w])__(?=\S)(.+?)(?<=\S)__(?!\w)/g;
const SINGLE_UNDERSCORE =
  /(?<![\\\w_])_(?=[^\s_])(.+?)(?<=[^\s\\_])_(?![\w_])/g;
const AUTOLINK = /<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/g;
const EMAIL_AUTOLINK = /<([^\s<>@!#]+@[^\s<>]+)>/g;
const IMAGE = /!\[([^\]\n]*)\]\(([^)\s]+)\)/g;
const LONE_IMAGE = /^!\[[^\]\n]*\]\([^)\s]+\)$/;
const ESCAPE_OR_ENTITY =
  /\\([!-/:-@[-`{-~])|&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));/g;
const SLACK_FILE = /^https:\/\/[a-z0-9-]+\.slack\.com\/files\//;
const SLACK_USER = /^https:\/\/[a-z0-9-]+\.slack\.com\/team\/U[A-Z0-9]+$/;
const SLACK_ARCHIVE =
  /^https:\/\/[a-z0-9-]+\.slack\.com\/archives\/(C[A-Z0-9]+)$/;
const MENTION_TARGET = /^([@#])[A-Z0-9]+$/;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  apos: "'",
  copy: "©",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
  reg: "®",
};

const outsideInlineCode = (text: string, edit: (part: string) => string) => {
  let result = "";
  let from = 0;
  for (const match of text.matchAll(INLINE_CODE)) {
    result += edit(text.slice(from, match.index)) + match[0];
    from = match.index + match[0].length;
  }
  return result + edit(text.slice(from));
};

const embed =
  (domain: string, alone: boolean) =>
  (raw: string, alt: string, url: string): string => {
    const mention = MENTION_TARGET.exec(url);
    if (mention !== null) {
      return alone && mention[1] === "@"
        ? `![](https://${domain}.slack.com/team/${url.slice(1)})`
        : `<${url}>`;
    }
    const channel = SLACK_ARCHIVE.exec(url)?.[1];
    if (channel !== undefined) {
      return `<#${channel}>`;
    }
    if (SLACK_USER.test(url)) {
      return raw;
    }
    if (SLACK_FILE.test(url)) {
      return alone ? `![](${url})` : `[${alt}](${url})`;
    }
    return `[](${url})`;
  };

const decodeEscape = (
  raw: string,
  escaped: string | undefined,
  decimal: string | undefined,
  hex: string | undefined,
  name: string | undefined
) => {
  if (escaped !== undefined) {
    return escaped;
  }
  if (decimal !== undefined || hex !== undefined) {
    return String.fromCodePoint(
      decimal === undefined ? Number.parseInt(hex ?? "0", 16) : Number(decimal)
    );
  }
  return NAMED_ENTITIES[name ?? ""] ?? raw;
};

export const slackInline = (text: string, domain: string): string => {
  const alone = LONE_IMAGE.test(text.trim());
  return outsideInlineCode(text, (part) =>
    part
      .replace(DOUBLE_UNDERSCORE, "**$1**")
      .replace(SINGLE_UNDERSCORE, "*$1*")
      .replace(AUTOLINK, "[$1]($1)")
      .replace(EMAIL_AUTOLINK, "[$1](mailto:$1)")
      .replace(IMAGE, embed(domain, alone))
      .replace(ESCAPE_OR_ENTITY, decodeEscape)
  );
};
