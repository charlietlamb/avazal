import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import type { ReactNode } from "react";

interface FormDialogProps {
  children: ReactNode;
  className?: string;
  description?: string;
  noValidate?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  open: boolean;
  title: string;
}

export function FormDialog({
  open,
  onClose,
  title,
  className,
  description,
  noValidate,
  onSubmit,
  children,
}: FormDialogProps) {
  return (
    <BaseDialog
      className={className}
      description={description}
      onClose={onClose}
      open={open}
      title={title}
    >
      <form
        className="grid gap-4"
        noValidate={noValidate}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {children}
      </form>
    </BaseDialog>
  );
}
