import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { cn } from "@avazal/ui/lib/utils";
import { LeaveGuard } from "@/components/settings/forms/leave-guard";
import { TriggerComposer } from "@/components/triggers/compose/trigger-composer";
import { NextSlots } from "@/components/triggers/editor/next-slots";
import { PastMatches } from "@/components/triggers/editor/past-matches";
import { matchesQueryOf } from "@/triggers/past-matches";
import { valuesOf } from "@/triggers/trigger-draft";
import { useTriggerCompose } from "@/triggers/use-trigger-compose";

const NOTE = "text-ink-muted text-xs leading-4";

export function EditTrigger({ trigger }: { readonly trigger: Trigger }) {
  const compose = useTriggerCompose({
    id: trigger.id,
    ownerId: trigger.ownerId,
    values: valuesOf(trigger),
  });
  const { actions, meta, state } = compose;
  const { channels, people } = meta.fields;
  const { values } = state;
  const showDetails = !state.dirty;
  const matches =
    showDetails && values.kind === "message"
      ? matchesQueryOf(trigger.id, values.conditions)
      : null;
  return (
    <div className="flex w-180 max-w-full shrink-0 flex-col gap-2">
      <LeaveGuard unsaved={state.dirty && !state.saving} />
      <div
        className={cn(
          "flex h-6 items-center justify-end gap-2 px-1",
          !state.dirty && "invisible"
        )}
      >
        <span className={NOTE}>Unsaved edit</span>
        <span aria-hidden className="text-ink-ghost text-xs">
          ·
        </span>
        <button
          className="rounded-xs font-medium text-ink-body text-xs outline-none hover:text-ink focus-visible:text-ink"
          onClick={actions.discard}
          type="button"
        >
          Discard
        </button>
      </div>
      <TriggerComposer compose={compose} />
      {matches === null ? null : (
        <PastMatches channels={channels} people={people} query={matches} />
      )}
      {showDetails && values.kind === "schedule" && meta.zone !== null ? (
        <NextSlots schedule={values.schedule} zone={meta.zone} />
      ) : null}
    </div>
  );
}
