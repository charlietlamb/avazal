import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";

const PLACEHOLDERS = [
  ["Charlie", "opened a pull request for retries"],
  ["Priya", "posted in eng"],
  ["Dan", "moved ENG-312 to In review"],
] as const;

export function LogRowsSkeleton({
  count = PLACEHOLDERS.length,
  label = "Loading older events",
}: {
  readonly count?: number;
  readonly label?: string;
}) {
  return (
    <SkeletonScope>
      <div aria-label={label} role="status">
        {Array.from({ length: count }, (_, index) => {
          const [actor, summary] = PLACEHOLDERS[index % PLACEHOLDERS.length];
          return (
            <div
              className="flex h-8.5 items-center px-2"
              data-testid="log-row-skeleton"
              key={index}
            >
              <div className="w-13 shrink-0 font-mono text-xs/4 max-sm:w-11">
                <span>00:00</span>
              </div>
              <div className="skeleton-block mr-1 size-3.5 shrink-0 rounded-[3px]" />
              <div className="flex min-w-0 items-center gap-1.5 text-label/4.5">
                <span className="font-medium">{actor}</span>
                <span>{summary}</span>
              </div>
            </div>
          );
        })}
      </div>
    </SkeletonScope>
  );
}
