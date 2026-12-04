import { cn } from "@avazal/ui/lib/utils";

export type RailPosition = "first" | "middle" | "last";

export function ChainRail({ position }: { readonly position: RailPosition }) {
  return (
    <div className="flex w-5 shrink-0 flex-col items-center">
      <div
        className={cn(
          "h-3.5 w-px shrink-0",
          position !== "first" && "bg-line-strong"
        )}
      />
      <div
        className={cn(
          "size-2 shrink-0 rounded-xs",
          position === "last"
            ? "bg-success shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-success)_18%,transparent)]"
            : "bg-panel shadow-[inset_0_0_0_1.5px_var(--color-ink-subtle)]"
        )}
      />
      {position !== "last" && (
        <div className="w-px grow basis-0 bg-line-strong" />
      )}
    </div>
  );
}
