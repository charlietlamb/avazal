import { ExternalId } from "@avazal/schema/chat-ids";
import {
  BroadcastRange,
  type Inline,
  type RichText,
  type RichTextBlock,
  type TextStyle,
} from "@avazal/schema/chat-rich-text";
import { Option, Schema } from "effect";

const TOKEN =
  /<([^>\n]+)>|`([^`\n]+)`|\*([^*\n]+)\*|_([^_\n]+)_|~([^~\n]+)~|:([a-z0-9_+-]+):/g;
const QUOTE = /^(?:&gt;|>)\s?/;
const decodeRange = Schema.decodeUnknownOption(BroadcastRange);

const decodeEntities = (text: string) =>
  text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

const text = (value: string, style?: TextStyle): Inline =>
  style === undefined
    ? { _tag: "Text", text: decodeEntities(value) }
    : { _tag: "Text", text: decodeEntities(value), style };

const angle = (body: string): Inline => {
  const [target = "", label] = body.split("|");
  if (target.startsWith("@")) {
    return {
      _tag: "MemberMention",
      memberId: ExternalId.make(target.slice(1)),
    };
  }
  if (target.startsWith("#")) {
    return {
      _tag: "ConversationMention",
      conversationExternalId: ExternalId.make(target.slice(1)),
    };
  }
  if (target.startsWith("!subteam^")) {
    return {
      _tag: "GroupMention",
      groupId: ExternalId.make(target.slice("!subteam^".length)),
    };
  }
  const range = target.startsWith("!")
    ? decodeRange(target.slice(1))
    : Option.none();
  if (Option.isSome(range)) {
    return { _tag: "Broadcast", range: range.value };
  }
  return label === undefined
    ? { _tag: "Link", url: decodeEntities(target) }
    : {
        _tag: "Link",
        url: decodeEntities(target),
        text: decodeEntities(label),
      };
};

const tokenInline = (match: RegExpExecArray): Inline => {
  const [, link, code, bold, italic, strike, emoji] = match;
  if (link !== undefined) {
    return angle(link);
  }
  if (code !== undefined) {
    return text(code, { code: true });
  }
  if (bold !== undefined) {
    return text(bold, { bold: true });
  }
  if (italic !== undefined) {
    return text(italic, { italic: true });
  }
  if (strike !== undefined) {
    return text(strike, { strike: true });
  }
  return { _tag: "Emoji", name: emoji ?? "" };
};

export const mrkdwnInlines = (source: string): readonly Inline[] => {
  const inlines: Inline[] = [];
  let last = 0;
  for (const match of source.matchAll(TOKEN)) {
    if (match.index > last) {
      inlines.push(text(source.slice(last, match.index)));
    }
    inlines.push(tokenInline(match));
    last = match.index + match[0].length;
  }
  if (last < source.length) {
    inlines.push(text(source.slice(last)));
  }
  return inlines;
};

interface Run {
  readonly lines: readonly string[];
  readonly quote: boolean;
}

const runsOf = (lines: readonly string[]) => {
  const runs: Run[] = [];
  for (const line of lines) {
    const quote = QUOTE.test(line);
    const body = quote ? line.replace(QUOTE, "") : line;
    const last = runs.at(-1);
    if (last?.quote === quote) {
      runs[runs.length - 1] = { quote, lines: [...last.lines, body] };
    } else {
      runs.push({ quote, lines: [body] });
    }
  }
  return runs;
};

const runBlock = (run: Run): RichTextBlock => {
  const inlines = mrkdwnInlines(run.lines.join("\n"));
  return run.quote ? { _tag: "Quote", inlines } : { _tag: "Section", inlines };
};

export const mrkdwnToRichText = (source: string): RichText => ({
  blocks: runsOf(source.split("\n")).map(runBlock),
});
