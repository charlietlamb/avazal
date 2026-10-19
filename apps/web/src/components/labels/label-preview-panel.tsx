import { Button } from "@avazal/ui/components/button";
import { Option } from "effect";
import { LabelPreviewResults } from "@/components/labels/label-preview-results";
import {
  type LabelFormValues,
  sameInput,
  toLabelInput,
} from "@/labels/label-form";
import type { LabelPreviewState } from "@/labels/use-label-preview";

interface PreviewStatus {
  readonly failed: boolean;
  readonly hasResult: boolean;
  readonly pending: boolean;
  readonly stale: boolean;
}

const hint = ({ failed, hasResult, pending, stale }: PreviewStatus) => {
  if (pending) {
    return "Reading your recent emails…";
  }
  if (failed) {
    return "Couldn't run the preview. Try again.";
  }
  if (stale) {
    return "You changed the label since this preview.";
  }
  return hasResult
    ? "Avazal would add this label to these emails."
    : "Check which recent emails this label catches before you save.";
};

export function LabelPreviewPanel({
  preview,
  values,
}: {
  readonly preview: LabelPreviewState;
  readonly values: LabelFormValues;
}) {
  const input = toLabelInput(values);
  const { result, pending, failed } = preview;
  const stale = result !== null && !sameInput(result.input, values);
  return (
    <section
      aria-label="Preview"
      className="flex flex-col gap-3 border-border border-t p-5"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-medium text-xs leading-4">Preview</h3>
          <p
            aria-live="polite"
            className={
              failed
                ? "text-destructive text-xs leading-4"
                : "text-ink-faint text-xs leading-4"
            }
          >
            {hint({ failed, hasResult: result !== null, pending, stale })}
          </p>
        </div>
        <Button
          disabled={pending || Option.isNone(input)}
          onClick={() => Option.map(input, preview.run)}
          size="mail-sm"
          type="button"
          variant="line"
        >
          {result ? "Preview again" : "Preview"}
        </Button>
      </div>
      {result ? (
        <LabelPreviewResults
          color={values.color}
          dimmed={stale || pending}
          preview={result.preview}
        />
      ) : null}
    </section>
  );
}
