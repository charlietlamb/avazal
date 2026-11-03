import type { RichText } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import type { TableColumn } from "@/chat/app-content/app-content";
import { RichTextView } from "@/components/chat/rich-text";

const TONE = {
  header: "font-medium text-ink-muted text-xs leading-4",
  first: "text-ink-secondary text-label leading-5",
  body: "text-ink-body text-label leading-4.5",
} as const;

const plainCell = (value: RichText | undefined): string | null => {
  const [first, ...rest] = value?.blocks ?? [];
  if (first === undefined) {
    return "";
  }
  if (first._tag !== "Section" || rest.length > 0) {
    return null;
  }
  return first.inlines.every(
    (inline) => inline._tag === "Text" && inline.style === undefined
  )
    ? first.inlines
        .map((inline) => (inline._tag === "Text" ? inline.text : ""))
        .join("")
    : null;
};

export function TableCell({
  column,
  tone,
  value,
}: {
  readonly column: TableColumn | undefined;
  readonly tone: keyof typeof TONE;
  readonly value: RichText | undefined;
}) {
  const className = cn(
    TONE[tone],
    tone === "body" && column?.numeric === true && "text-ink tabular-nums"
  );
  const text = plainCell(value);
  if (text !== null) {
    return <span className={className}>{text}</span>;
  }
  return (
    <RichTextView
      className={cn("gap-0", className)}
      content={value ?? { blocks: [] }}
    />
  );
}
