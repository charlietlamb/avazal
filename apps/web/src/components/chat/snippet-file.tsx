import type { ChatFile } from "@avazal/schema/chat-message";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { fileLinkAttributes } from "@/chat/file-links";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { CODE_LINE_PX, CodeText } from "@/components/chat/code-text";
import { fileKindOf } from "@/components/chat/file-kind";
import { SentFileChip } from "@/components/chat/sent-file-chip";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { fileExtension } from "@/mail/compose-attachments";

const FOLD_LINES = 8;
const BYTES_PER_LINE = 36;
const PLAIN_TYPES: ReadonlySet<string> = new Set(["text", "post", "auto"]);

const estimatedLines = (file: ChatFile) =>
  Math.max(1, Math.ceil((file.size ?? BYTES_PER_LINE) / BYTES_PER_LINE));

const languageOf = (file: ChatFile) =>
  file.fileType === null || PLAIN_TYPES.has(file.fileType)
    ? null
    : file.fileType;

const fetchText = async (href: string) => {
  const response = await fetch(href, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`snippet ${response.status}`);
  }
  return response.text();
};

const bodyHeight = (lines: number, loaded: boolean, folded: boolean) => {
  if (folded) {
    return FOLD_LINES * CODE_LINE_PX;
  }
  return loaded ? undefined : lines * CODE_LINE_PX;
};

const showAll = (lines: number | null) =>
  lines === null ? "Show all lines" : `Show all ${lines} lines`;

function SnippetFallback({ file }: { readonly file: ChatFile }) {
  return (
    <div className="flex flex-col gap-1.5">
      <SentFileChip file={file} />
      <p className="text-ink-subtle text-xs">
        Preview unavailable, the file still downloads.
      </p>
    </div>
  );
}

export function SnippetFile({ file }: { readonly file: ChatFile }) {
  const href = useFileHref()(file, "full");
  const [open, setOpen] = useState(false);
  const text = useQuery({
    queryKey: ["chat", "snippet", href],
    queryFn: () => fetchText(href ?? ""),
    enabled: href !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (href === null || text.isError) {
    return <SnippetFallback file={file} />;
  }
  const code = text.data;
  const lines =
    code === undefined ? estimatedLines(file) : code.split("\n").length;
  const folds = lines > FOLD_LINES;
  const folded = folds && !open;
  const { icon: Glyph } = fileKindOf(
    fileExtension(file.name) || (file.fileType ?? "")
  );
  return (
    <div
      className="flex w-160 max-w-full flex-col overflow-hidden rounded-control bg-raised ring-1 ring-border ring-inset"
      data-snippet=""
    >
      <div className="flex h-8 shrink-0 items-center gap-1.5 border-border-subtle border-b pr-2 pl-3 text-xs">
        <Glyph className="size-3.25 shrink-0 text-ink-muted" weight="bold" />
        <span className="min-w-0 truncate font-medium text-ink-menu">
          {file.title ?? file.name}
        </span>
        <span className="flex-1 text-ink-subtle tabular-nums">
          {code === undefined ? null : `${lines} lines`}
        </span>
        <a
          aria-label={`Download ${file.name}`}
          className={`flex size-5.5 shrink-0 items-center justify-center rounded-item text-ink-faint outline-none hover:bg-alpha-8 hover:text-ink-secondary ${FOCUS_RING} [&_svg]:size-3.25`}
          href={href}
          {...fileLinkAttributes("download", file.name)}
        >
          <DownloadIcon />
        </a>
      </div>
      <div className="relative px-3 py-2">
        <CodeText
          className="overflow-hidden"
          code={code ?? ""}
          language={languageOf(file)}
          style={{ height: bodyHeight(lines, code !== undefined, folded) }}
        />
        {folded ? (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-b from-transparent to-raised" />
        ) : null}
      </div>
      {folds ? (
        <button
          className="flex h-7.5 shrink-0 items-center justify-center border-border-subtle border-t font-medium text-ink-muted text-xs outline-none hover:text-ink-secondary focus-visible:bg-alpha-4"
          onClick={() => setOpen(!open)}
          type="button"
        >
          {open ? "Show less" : showAll(code === undefined ? null : lines)}
        </button>
      ) : null}
    </div>
  );
}
