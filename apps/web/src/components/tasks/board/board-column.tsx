import type { ComponentProps } from "react";

export function BoardColumn(props: ComponentProps<"section">) {
  return <section className="flex w-67 shrink-0 flex-col gap-1.5" {...props} />;
}
