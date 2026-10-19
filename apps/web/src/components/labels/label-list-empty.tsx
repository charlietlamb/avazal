import { Button } from "@avazal/ui/components/button";

export function LabelListEmpty({
  onCreate,
}: {
  readonly onCreate: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[10px] border border-border border-dashed px-6 py-10 text-center">
      <div className="flex flex-col gap-1">
        <p className="font-medium text-[13px] text-ink leading-5">
          No labels yet
        </p>
        <p className="max-w-xs text-ink-muted text-xs leading-4">
          Labels group mail by what it's about, like investors or customers.
        </p>
      </div>
      <Button onClick={onCreate} size="mail" variant="brand">
        Create a label
      </Button>
    </div>
  );
}
