import { Label } from "@avazal/ui/components/ui/label";
import { cn } from "@avazal/ui/lib/utils";
import type { AppBlock, AppControl } from "@/chat/app-content/app-content";
import { ActionScopeProvider } from "@/components/chat/block-actions";
import { ControlView } from "@/components/chat/block-controls";
import {
  CallBlock,
  FileBlock,
  ImageBlock,
  VideoBlock,
} from "@/components/chat/block-media";
import { BlockTable } from "@/components/chat/block-table";
import { ChartIcon } from "@/components/chat/chat-icons";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { RichFieldGrid } from "@/components/chat/rich-field-grid";
import { RichTextView } from "@/components/chat/rich-text";

const FIELD_LABEL = "font-semibold text-ink-muted text-xs leading-5";

const BLOCK_TEXT = "text-sm leading-5";

function InputBlock({
  block,
  id,
}: {
  readonly block: Extract<AppBlock, { kind: "input" }>;
  readonly id: string;
}) {
  const label = block.optional ? `${block.label} (optional)` : block.label;
  const inline =
    block.control.kind === "choices" && block.control.style === "radios";
  return (
    <div
      className={cn(
        "flex w-105 max-w-full pt-1",
        inline ? "items-center gap-4" : "flex-col gap-1.5"
      )}
    >
      {inline ? (
        <span className={FIELD_LABEL}>{label}</span>
      ) : (
        <Label className="text-ink">{label}</Label>
      )}
      <ControlView control={block.control} id={id} label={label} />
      {block.hint === null ? null : (
        <span className="text-ink-faint text-xs">{block.hint}</span>
      )}
    </div>
  );
}

function Accessory({
  control,
  id,
}: {
  readonly control: AppControl | null;
  readonly id: string;
}) {
  return control === null ? null : <ControlView control={control} id={id} />;
}

function Block({
  block,
  id,
}: {
  readonly block: AppBlock;
  readonly id: string;
}) {
  switch (block.kind) {
    case "heading":
      return (
        <p className="font-semibold text-base text-ink leading-5.5">
          {block.text}
        </p>
      );
    case "text":
      return block.accessory === null ? (
        <RichTextView className={BLOCK_TEXT} content={block.text} />
      ) : (
        <div className="flex items-start gap-4">
          <RichTextView
            className={cn("min-w-0 flex-1", BLOCK_TEXT)}
            content={block.text}
          />
          <Accessory control={block.accessory} id={id} />
        </div>
      );
    case "rich":
      return <RichTextView className={BLOCK_TEXT} content={block.text} />;
    case "fields":
      return (
        <RichFieldGrid
          fields={block.fields.map((field) => ({ ...field, wide: false }))}
          size="block"
        />
      );
    case "context":
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          {block.elements.map((element, index) =>
            element.kind === "image" ? (
              <img
                alt={element.alt}
                className="size-4 shrink-0 rounded-tile object-cover"
                height={16}
                key={`image:${index}`}
                src={element.url}
                width={16}
              />
            ) : (
              <RichTextView
                className="text-ink-faint text-xs"
                content={element.text}
                key={`text:${index}`}
              />
            )
          )}
        </div>
      );
    case "actions":
      return (
        <div className="flex flex-wrap items-center gap-2">
          {block.controls.map((control, index) => (
            <ControlView
              control={control}
              id={`${id}:${index}`}
              key={`control:${index}`}
            />
          ))}
        </div>
      );
    case "divider":
      return <div className="h-px w-full bg-border" />;
    case "image":
      return (
        <ImageBlock alt={block.alt} source={block.source} title={block.title} />
      );
    case "table":
      return <BlockTable table={block.table} />;
    case "video":
      return <VideoBlock video={block.video} />;
    case "file":
      return <FileBlock file={block.file} />;
    case "call":
      return <CallBlock call={block.call} />;
    case "input":
      return <InputBlock block={block} id={id} />;
    default:
      return (
        <div className="flex h-9 items-center gap-2 rounded-md px-2.5 ring-1 ring-border ring-inset">
          <ChartIcon className="text-ink-subtle" />
          <span className="flex-1 text-ink-muted text-xs">
            {block.label} Avazal can't show yet
          </span>
          <LinkOutLabel className="text-2xs" />
        </div>
      );
  }
}

export function AppBlocks({
  blocks,
  className,
}: {
  readonly blocks: readonly AppBlock[];
  readonly className?: string;
}) {
  return (
    <div className={cn("flex w-160 max-w-full flex-col gap-2.5", className)}>
      <ActionScopeProvider>
        {blocks.map((block, index) => (
          <Block
            block={block}
            id={`block:${index}`}
            key={`${block.kind}:${index}`}
          />
        ))}
      </ActionScopeProvider>
    </div>
  );
}
