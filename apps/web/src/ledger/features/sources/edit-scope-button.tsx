import { type ReactNode, useState } from "react";
import { Button } from "@/ledger/components/controls/button";

export function EditScopeButton({
  label,
  dialog,
}: {
  readonly label: string;
  readonly dialog: (
    open: boolean,
    onOpenChange: (open: boolean) => void
  ) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        className="mt-7 self-start"
        onClick={() => setOpen(true)}
        variant="outline"
      >
        {label}
      </Button>
      {dialog(open, setOpen)}
    </>
  );
}
