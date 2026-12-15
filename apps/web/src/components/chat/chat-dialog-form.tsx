import type { ReactNode } from "react";

export function ChatDialogForm({
  children,
  className = "contents",
  onSubmit,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly onSubmit: () => void | Promise<void>;
}) {
  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}
