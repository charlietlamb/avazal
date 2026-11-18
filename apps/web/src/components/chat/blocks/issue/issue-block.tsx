import { Badge } from "@avazal/ui/components/badge/badge";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { IssueSource } from "@/components/chat/blocks/issue/issue-source";
import { RichFieldGrid } from "@/components/chat/blocks/rich-field-grid";
import { ControlView } from "@/components/chat/controls/control-view";
import { RichTextView } from "@/components/chat/rich-text";

const SECTION = "border-border border-t px-3.5";

export function IssueBlock({ block, id }: BlockProps<"issue">) {
  return (
    <div className="flex w-170 max-w-full flex-col gap-1.5" data-issue="">
      {block.alert === null ? null : (
        <p className="text-ink-body text-message">{block.alert} alert</p>
      )}
      <div className="flex flex-col overflow-hidden rounded-lg bg-alpha-4 ring-1 ring-border ring-inset">
        <div className="flex flex-col gap-2.5 px-3.5 py-3">
          <div className="flex h-5 min-w-0 items-center gap-2">
            <Badge.Dot tone={block.tone} />
            <a
              className="shrink-0 font-medium text-ink text-message hover:underline"
              href={block.url ?? undefined}
              rel="noreferrer"
              target="_blank"
            >
              {block.title}
            </a>
            {block.culprit === null ? null : (
              <span className="min-w-0 truncate font-mono text-ink-faint text-xs">
                {block.culprit}
              </span>
            )}
            {block.note === null ? null : (
              <Badge
                className="ml-auto"
                title={block.note.detail ?? undefined}
                tone="attention"
                variant="state"
              >
                {block.note.label}
              </Badge>
            )}
          </div>
          {block.message === null ? null : (
            <RichTextView
              className="text-ink-body text-message leading-5.5"
              content={block.message}
            />
          )}
        </div>
        {block.fields.length === 0 ? null : (
          <div className={`${SECTION} py-3`}>
            <RichFieldGrid
              className="gap-y-3 *:last:**:whitespace-nowrap"
              fields={block.fields.map((field) => ({ ...field, wide: false }))}
              size="card"
            />
          </div>
        )}
        {block.controls.length === 0 ? null : (
          <div
            className={`${SECTION} flex flex-wrap items-center gap-2 py-2.5`}
          >
            {block.controls.map((control, index) => (
              <ControlView
                control={control}
                id={`${id}:${index}`}
                key={`control:${index}`}
              />
            ))}
          </div>
        )}
      </div>
      <IssueSource issue={block} />
    </div>
  );
}
