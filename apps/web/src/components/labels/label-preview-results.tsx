import type { LabelColor, LabelPreview } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { LabelPreviewRow } from "@/components/labels/label-preview-row";

const summary = ({ scanned, matches }: LabelPreview) =>
  matches.length === 0
    ? `None of your last ${scanned} emails match. Try a broader description.`
    : `${matches.length} of your last ${scanned} emails match`;

export function LabelPreviewResults({
  color,
  dimmed,
  preview,
}: {
  readonly color: LabelColor;
  readonly dimmed: boolean;
  readonly preview: LabelPreview;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-lg bg-background/60 p-1 transition-opacity duration-150",
        dimmed && "opacity-50"
      )}
    >
      <p className="px-2.5 pt-2 pb-1.5 text-ink-muted text-xs leading-4">
        {summary(preview)}
      </p>
      {preview.matches.length > 0 ? (
        <ul className="flex flex-col">
          {preview.matches.map((match) => (
            <LabelPreviewRow
              color={color}
              key={match.messageId}
              match={match}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
