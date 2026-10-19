import { Button } from "@avazal/ui/components/button";

export function LabelListEmpty({
  onCreate,
}: {
  readonly onCreate: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3 px-4 py-5">
      <div className="flex flex-col gap-1">
        <p className="font-medium text-[13px] text-ink leading-4">
          No labels yet
        </p>
        <p className="text-ink-faint text-xs leading-4">
          Labels group mail by what it's about, like investors or customers.
        </p>
      </div>
      <Button onClick={onCreate} size="mail-sm" variant="default">
        Create a label
      </Button>
    </div>
  );
}
