import {
  EXTERNAL_SENDER,
  type WhenKind,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Filter } from "@avazal/schema/filters/filter";
import { cn } from "@avazal/ui/lib/utils";
import { WarningCircleIcon } from "@phosphor-icons/react";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";

const readsCustomers = (kind: WhenKind, conditions: readonly Filter[]) =>
  kind === "message" &&
  conditions.some(
    ({ fieldId, op }) =>
      fieldId === "from" &&
      (op._tag === "Is" || op._tag === "IsNot") &&
      op.values.includes(EXTERNAL_SENDER)
  );

const ROW =
  "flex min-h-8 items-center gap-2 rounded-row px-2.5 py-1.5 text-label leading-4";

export function ComposeNotes({
  compose,
}: {
  readonly compose: TriggerCompose;
}) {
  const { actions, state } = compose;
  const instead = state.values.routes.some(({ _tag }) => _tag === "Me");
  const note = state.failure ?? state.clarify;
  const guessed =
    state.pinned.when === undefined &&
    readsCustomers(state.values.kind, state.values.conditions);
  if (note === null && state.unsupported.length === 0 && !guessed) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1 px-2 pb-1" data-design="compose-notes">
      {guessed ? (
        <p className={cn(ROW, "text-ink-muted")} role="status">
          “Customers” means anyone outside your team. Change who in When.
        </p>
      ) : null}
      {state.unsupported.map((phrase) => (
        <p
          className={cn(ROW, "bg-attention-surface text-attention")}
          key={phrase}
          role="status"
        >
          <WarningCircleIcon className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="font-medium">Can’t {phrase} yet.</span>
            {instead ? (
              <span className="text-ink-secondary">
                {" "}
                You’ll get it as an Avazal message instead.
              </span>
            ) : null}
          </span>
          <button
            className="shrink-0 rounded-xs text-ink-muted text-xs outline-none hover:text-ink focus-visible:text-ink"
            onClick={() => actions.dismiss(phrase)}
            type="button"
          >
            Got it
          </button>
        </p>
      ))}
      {note === null ? null : (
        <p
          className={cn(
            ROW,
            state.failure === null ? "text-ink-muted" : "text-destructive"
          )}
          role={state.failure === null ? "status" : "alert"}
        >
          {note}
        </p>
      )}
    </div>
  );
}
