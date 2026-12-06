import { cn } from "@avazal/ui/lib/utils";

export function ThreadChecks({ conclusion }: { readonly conclusion: string }) {
  const passing = conclusion === "success";
  return (
    <>
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-[3px]",
          passing ? "bg-success" : "bg-destructive"
        )}
      />
      <span className="shrink-0 text-ink-muted text-xs/4">
        {passing ? "Checks passing" : "Checks failing"}
      </span>
    </>
  );
}
