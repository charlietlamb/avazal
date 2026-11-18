import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { mrkdwnToRichText } from "@avazal/slack/mapping/mrkdwn/mrkdwn";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { format, isValid, parseISO } from "date-fns";
import { Option, Schema } from "effect";
import type {
  AppControl,
  AppField,
  AppIssue,
} from "@/chat/app-content/app-content";
import { control } from "@/chat/app-content/slack/slack-elements";
import { TextObject } from "@/chat/app-content/slack/slack-text";
import { linkSegments } from "@/lib/links/linkify";

const RawBlock = Schema.Struct({
  type: Schema.String,
  block_id: Schema.optional(Schema.String),
  text: Schema.optional(TextObject),
  elements: Schema.optional(Schema.Array(Schema.Unknown)),
});
type RawBlock = typeof RawBlock.Type;

const decodeBlock = Schema.decodeUnknownOption(RawBlock);
const decodeText = Schema.decodeUnknownOption(TextObject);

const TITLE = /^((?::[\w+-]+:\s*)*)<([^|>]+)\|([^>]+)>$/;
const LINK = /^<([^|>]+)\|([^>]+)>$/;
const SHORT_ID = /Short ID: (\S+)/;
const STAT = /^([A-Z][\w.]*(?: [A-Z][\w.]*)*): \*([^*]+)\*$/;
const TAG = /([\w.:-]+): (?:`([^`]*)`|<[^|>]+\|([^>]+)>)/g;
const FENCE = /^```|```$/g;
const EMOJI = /:[\w+-]+:\s*/g;
const SHORTCODE = /[\w+-]+/;
const GAP = / {3,}/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ELLIPSIS = /(\.{3}|…)$/;

const TONE: Readonly<Record<string, StatusTone>> = {
  red_circle: "error",
  large_red_circle: "error",
  large_orange_circle: "warning",
  large_yellow_circle: "warning",
  white_check_mark: "ok",
};

const LABEL: Readonly<Record<string, string>> = { "Users Affected": "Users" };

const unescaped = (text: string) =>
  text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

const sentenceCase = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

const textOf = (block: RawBlock) =>
  block.text?.text ??
  (block.elements ?? [])
    .flatMap((element) => Option.toArray(decodeText(element)))
    .map((object) => object.text)
    .join(" ");

const statValue = (value: string) => {
  const date = ISO_DATE.test(value) ? parseISO(value) : null;
  if (date === null || !isValid(date)) {
    return value;
  }
  return format(
    date,
    date.getFullYear() === new Date().getFullYear() ? "MMM d" : "MMM d, yyyy"
  );
};

const fieldOf = (label: string, value: string): AppField => ({
  label,
  value: plainRichText(unescaped(value)),
});

const statsOf = (text: string): readonly AppField[] | null => {
  const stats = text.split(GAP).map((part) => STAT.exec(part.trim()));
  return stats.every((stat) => stat !== null)
    ? stats.map(([, label = "", value = ""]) =>
        fieldOf(LABEL[label] ?? sentenceCase(label), statValue(value))
      )
    : null;
};

const tagsOf = (text: string): readonly AppField[] =>
  [...text.matchAll(TAG)]
    .map(([, key = "", code, link]) => [key, code ?? link ?? ""] as const)
    .sort(([, a], [, b]) => a.length - b.length)
    .map(([key, value]) => fieldOf(key, value));

const linked = (inline: Inline): readonly Inline[] =>
  inline._tag === "Text" && inline.style === undefined
    ? linkSegments(inline.text).map((segment) =>
        segment.kind === "link"
          ? { _tag: "Link", url: segment.href }
          : { _tag: "Text", text: segment.text }
      )
    : [inline];

const messageOf = (text: string): RichText => ({
  blocks: mrkdwnToRichText(text.trim().replace(FENCE, "").trim()).blocks.map(
    (block) =>
      block._tag === "Code" || block._tag === "Section"
        ? { _tag: "Section", inlines: block.inlines.flatMap(linked) }
        : block
  ),
});

const noteOf = (text: string): NonNullable<AppIssue["note"]> => {
  const note = unescaped(
    text.slice("notes: ".length).replace(EMOJI, "")
  ).trim();
  const split = note.indexOf(": ");
  return split === -1
    ? { label: sentenceCase(note), detail: null }
    : {
        label: sentenceCase(note.slice(0, split)),
        detail: note.slice(split + 2),
      };
};

const tidy = (entry: AppControl): AppControl =>
  entry.kind === "select" && entry.select.placeholder !== null
    ? {
        ...entry,
        select: {
          ...entry.select,
          placeholder: sentenceCase(
            entry.select.placeholder.replace(ELLIPSIS, "")
          ),
        },
      }
    : entry;

const isPrimary = (entry: AppControl) =>
  entry.kind === "button" && entry.button.tone === "primary";

const controlsOf = (block: RawBlock): readonly AppControl[] => {
  const all = (block.elements ?? []).flatMap(
    (element) => control(element, block.block_id ?? null) ?? []
  );
  return [
    ...all.filter(isPrimary),
    ...all.filter((entry) => !isPrimary(entry)),
  ].map(tidy);
};

const linkOf = (value: string) => {
  const link = LINK.exec(value.trim());
  return link === null
    ? { name: unescaped(value.trim()), url: null }
    : { name: unescaped(link[2] ?? ""), url: link[1] ?? null };
};

const footerOf = (text: string) => {
  const parts = new Map(
    text.split(GAP).flatMap((part) => {
      const split = part.indexOf(": ");
      return split === -1
        ? []
        : [[part.slice(0, split).trim(), part.slice(split + 2)] as const];
    })
  );
  const project = parts.get("Project");
  const alert = parts.get("Alert");
  return {
    alert: alert === undefined ? null : linkOf(alert).name,
    project: project === undefined ? null : linkOf(project),
  };
};

type Part = Partial<
  Pick<AppIssue, "culprit" | "message" | "note"> & {
    readonly controls: readonly AppControl[];
    readonly stats: readonly AppField[];
    readonly tags: readonly AppField[];
  }
>;

const partOf = (block: RawBlock, culprit: boolean): Part | null => {
  if (block.type === "actions") {
    return { controls: controlsOf(block) };
  }
  if (block.type === "image") {
    return {};
  }
  const text = textOf(block).trim();
  if (block.type === "section" && text.startsWith("```")) {
    return { message: messageOf(text) };
  }
  if (block.type === "section" && text.startsWith("notes: ")) {
    return { note: noteOf(text) };
  }
  const stats = block.type === "context" ? statsOf(text) : null;
  if (stats !== null) {
    return { stats };
  }
  const tags = tagsOf(text);
  if (tags.length > 0) {
    return { tags };
  }
  return block.type === "context" && culprit
    ? { culprit: unescaped(text) }
    : null;
};

export const sentryIssue = (raw: readonly unknown[]): AppIssue | null => {
  const blocks = raw.flatMap((entry) => Option.toArray(decodeBlock(entry)));
  const [head, ...rest] = blocks;
  const footer = rest.at(-1);
  const title =
    head?.type === "section" ? TITLE.exec(textOf(head).trim()) : null;
  const footerText = footer?.type === "context" ? textOf(footer) : "";
  const shortId = SHORT_ID.exec(footerText);
  if (blocks.length !== raw.length || title === null || shortId === null) {
    return null;
  }
  const parts = rest
    .slice(0, -1)
    .map((block, index) => partOf(block, index === 0));
  if (parts.some((part) => part === null)) {
    return null;
  }
  const part = Object.assign({}, ...parts) as Part;
  const [, emoji = "", url = null, label = ""] = title;
  const [first = ""] = emoji.match(SHORTCODE) ?? [];
  return {
    kind: "issue",
    tone: TONE[first] ?? "neutral",
    title: unescaped(label.replaceAll("*", "")),
    url,
    culprit: part.culprit ?? null,
    message: part.message ?? null,
    note: part.note ?? null,
    fields: [...(part.stats ?? []), ...(part.tags ?? [])],
    controls: part.controls ?? [],
    shortId: shortId[1] ?? null,
    ...footerOf(footerText),
  };
};
