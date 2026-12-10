import type { Attachment } from "@avazal/schema/chat/messages/message";
import type {
  Inline,
  RichText,
  RichTextText,
} from "@avazal/schema/chat/messages/rich-text";
import { claudeUnfurl, standaloneLink } from "@/chat/app-content/claude-unfurl";
import { APP_CONTENT } from "@/chat/app-content/decoders";

const LINE_BREAK = /(\r?\n)/;
interface Line {
  end?: RichTextText;
  readonly inlines: Inline[];
}

const withoutDuplicateLines = (
  inlines: readonly Inline[],
  isDuplicate: (inlines: readonly Inline[]) => boolean
): readonly Inline[] => {
  let line: Line = { inlines: [] };
  const lines = [line];
  for (const inline of inlines) {
    if (inline._tag !== "Text" || !inline.text.includes("\n")) {
      line.inlines.push(inline);
      continue;
    }
    inline.text.split(LINE_BREAK).forEach((text, index) => {
      if (index % 2 === 1) {
        line.end = { ...inline, text };
        line = { inlines: [] };
        lines.push(line);
      } else if (text !== "") {
        line.inlines.push({ ...inline, text });
      }
    });
  }
  const remaining = lines.filter(({ inlines: parts }) => !isDuplicate(parts));
  if (remaining.length === lines.length) {
    return inlines;
  }
  const joined: Inline[] = [];
  for (const [index, { inlines: parts, end }] of remaining.entries()) {
    const pieces =
      end !== undefined && index < remaining.length - 1
        ? [...parts, end]
        : parts;
    for (const piece of pieces) {
      const last = joined.at(-1);
      if (
        last?._tag === "Text" &&
        piece._tag === "Text" &&
        last.style === piece.style
      ) {
        joined[joined.length - 1] = { ...last, text: last.text + piece.text };
      } else {
        joined.push(piece);
      }
    }
  }
  return joined;
};

export const withoutAppUnfurlLinks = (
  content: RichText,
  attachments: readonly Attachment[]
): RichText => {
  const titles = attachments.flatMap((attachment) => {
    if (
      attachment._tag !== "ProviderBlocks" ||
      attachment.provider !== "slack" ||
      attachment.frame == null
    ) {
      return [];
    }
    const unfurl = claudeUnfurl(APP_CONTENT.slack(attachment.payload));
    return unfurl === null ? [] : [unfurl.title];
  });
  if (titles.length === 0) {
    return content;
  }

  const isDuplicate = (inlines: readonly Inline[]) => {
    const inline = standaloneLink(inlines);
    if (
      inline === null ||
      !URL.canParse(inline.url) ||
      attachments.some(
        (attachment) =>
          attachment._tag === "TaskPreview" && attachment.url === inline.url
      )
    ) {
      return false;
    }
    const url = new URL(inline.url).href;
    const label = inline.text?.trim();
    return titles.some(
      (title) =>
        url === title.url.href &&
        (!label || label === inline.url || label === title.link.text?.trim())
    );
  };

  return {
    blocks: content.blocks.flatMap<RichText["blocks"][number]>((block) => {
      if (block._tag !== "Section") {
        return [block];
      }
      const inlines = withoutDuplicateLines(block.inlines, isDuplicate);
      return inlines.length === 0 ? [] : [{ ...block, inlines }];
    }),
  };
};
