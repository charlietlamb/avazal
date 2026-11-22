import { cn } from "@avazal/ui/lib/utils";
import { useDemo } from "./demo-context";

const TIME = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export function DemoLog() {
  const { state } = useDemo();
  const log = state?.log ?? [];
  return (
    <section aria-label="Fired events" className="flex shrink-0 flex-col">
      <h3 className="mb-1.5 text-ink-faint text-xs">Fired</h3>
      {log.length === 0 ? (
        <p className="text-ink-subtle text-xs">Nothing fired yet.</p>
      ) : (
        <ol
          aria-live="polite"
          className="flex max-h-24 flex-col gap-1 overflow-y-auto"
        >
          {log.map((entry) => (
            <li className="flex gap-2 text-xs" key={entry.id}>
              <time className="shrink-0 text-ink-faint tabular-nums">
                {TIME.format(entry.at)}
              </time>
              <span
                className={cn(
                  "min-w-0 truncate",
                  entry.error === null ? "text-ink-body" : "text-destructive"
                )}
                title={entry.error ?? entry.label}
              >
                {entry.error === null
                  ? entry.label
                  : `${entry.label}: ${entry.error}`}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
