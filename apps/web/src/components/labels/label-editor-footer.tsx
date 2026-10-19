import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";

const status = (error: string | null, saved: boolean) => {
  if (error) {
    return error;
  }
  return saved
    ? "Saved. Labeling mail from the last 14 days."
    : "Labels mail from the last 14 days when you save.";
};

export function LabelEditorFooter({
  creating,
  error,
  onCancel,
  saved,
  submitting,
}: {
  readonly creating: boolean;
  readonly error: string | null;
  readonly onCancel: () => void;
  readonly saved: boolean;
  readonly submitting: boolean;
}) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-border border-t py-3 pr-3 pl-5">
      <p
        className={cn(
          "text-xs leading-4",
          error ? "text-destructive" : "text-ink-muted"
        )}
        role={error ? "alert" : "status"}
      >
        {status(error, saved)}
      </p>
      <div className="flex items-center gap-1.5">
        <Button onClick={onCancel} size="mail" type="button" variant="quiet">
          Cancel
        </Button>
        <Button disabled={submitting} size="mail" type="submit">
          {creating ? "Create label" : "Save changes"}
        </Button>
      </div>
    </footer>
  );
}
