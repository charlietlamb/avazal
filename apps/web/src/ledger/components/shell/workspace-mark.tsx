import { cn } from "@avazal/ui/lib/utils";

export function WorkspaceMark({ large = false }: { readonly large?: boolean }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center bg-ink",
        large ? "size-7 rounded-md" : "size-5 rounded-sm"
      )}
    >
      <span
        className={cn(
          "shrink-0 shadow-[inset_0_0_0_2px_var(--color-background)]",
          large ? "size-2.75 rounded-[3px]" : "size-2 rounded-xs"
        )}
      />
    </span>
  );
}
