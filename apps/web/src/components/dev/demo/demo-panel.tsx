import type { DemoCatalogue } from "@avazal/schema/dev/demo-triggers";
import { useMutation } from "@tanstack/react-query";
import { type DemoFire, fireDemo } from "@/demo/demo-api";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { DemoRow } from "./demo-row";

const STORIES = "Stories";

export function DemoPanel({
  catalogue,
}: {
  readonly catalogue: DemoCatalogue;
}) {
  const fire = useMutation({ mutationFn: fireDemo, meta: INLINE_ERRORS });
  const run = (next: DemoFire) => fire.mutate(next);
  const status = fire.error?.message ?? fire.data ?? "Pick an event to fire it";

  return (
    <div className="flex flex-col">
      <div className="max-h-[min(36rem,70vh)] overflow-y-auto p-1">
        <h3 className="px-2 pt-1.5 pb-1 text-ink-faint text-xs">{STORIES}</h3>
        {catalogue.stories.map((story) => (
          <DemoRow
            disabled={fire.isPending}
            hint={`${story.steps.length} steps`}
            key={story.name}
            label={story.label}
            onFire={() => run({ kind: "story", story: story.name })}
          />
        ))}
        {catalogue.events.map((entry) => (
          <section key={entry.event}>
            <h3 className="px-2 pt-3 pb-1 text-ink-faint text-xs">
              {entry.label}
            </h3>
            {entry.presets.map((preset) => (
              <DemoRow
                disabled={fire.isPending}
                hint={entry.event}
                key={preset.name}
                label={preset.label}
                onFire={() =>
                  run({
                    kind: "preset",
                    event: entry.event,
                    preset: preset.name,
                  })
                }
              />
            ))}
          </section>
        ))}
      </div>
      <p
        className="truncate border-border-subtle border-t px-3 py-2 text-ink-muted text-xs"
        role="status"
      >
        {status}
      </p>
    </div>
  );
}
