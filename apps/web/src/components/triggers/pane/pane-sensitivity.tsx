import type { PastMatchesQuery } from "@avazal/schema/ambient/triggers/past-match";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { StopSlider } from "@avazal/ui/components/inputs/stop-slider";
import { useQuery } from "@tanstack/react-query";
import {
  CAUGHT_SPAN,
  caughtCount,
  LEVEL_HINT,
  LEVEL_LABEL,
  LEVELS,
} from "@/triggers/sensitivity";
import {
  useSetSensitivity,
  useTriggerQueries,
} from "@/triggers/triggers-queries";

export function PaneSensitivity({
  editable,
  query,
  trigger,
}: {
  readonly editable: boolean;
  readonly query: PastMatchesQuery;
  readonly trigger: Trigger;
}) {
  const set = useSetSensitivity(trigger);
  const levels = useQuery(useTriggerQueries().matchLevels(query)).data;
  return (
    <section className="flex flex-col gap-2.5 px-5 pt-6">
      <StopSlider
        disabled={!editable}
        hints={LEVEL_HINT}
        label="Sensitivity"
        labels={LEVEL_LABEL}
        levels={LEVELS}
        onChange={(level) => set.mutate(level)}
        value={trigger.sensitivity}
      />
      <p
        className="min-h-4 text-ink-body text-xs leading-4"
        data-design="sensitivity-caught"
      >
        {levels === undefined ? null : (
          <>
            Would have caught{" "}
            <span className="font-medium text-ink">
              {caughtCount(levels, trigger.sensitivity)}
            </span>{" "}
            {CAUGHT_SPAN}
            {trigger.sensitivity === "relaxed" ? ", posted as drafts" : null}
          </>
        )}
      </p>
    </section>
  );
}
