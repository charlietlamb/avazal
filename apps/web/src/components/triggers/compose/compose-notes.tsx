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
  const { state } = compose;
  const { clarification, failure, notes, unsupported } = state;
  const guessed =
    state.fresh &&
    state.github === null &&
    readsCustomers(state.values.kind, state.values.conditions);
  if (
    clarification === null &&
    failure === null &&
    notes.length === 0 &&
    unsupported.length === 0 &&
    !guessed
  ) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1 px-2 pb-1" data-design="compose-notes">
      {guessed ? (
        <p className={cn(ROW, "text-ink-muted")} role="status">
          “Customers” means anyone outside your team. Name people to narrow it.
        </p>
      ) : null}
      {clarification === null ? null : (
        <p className={cn(ROW, "text-ink")} role="status">
          {clarification.question}
          {clarification.choices.length === 0
            ? null
            : ` Options: ${clarification.choices.join(", ")}.`}
        </p>
      )}
      {notes.map((note) => (
        <p className={cn(ROW, "text-ink-muted")} key={note} role="status">
          {note}
        </p>
      ))}
      {unsupported.map((phrase) => (
        <p className={cn(ROW, "text-ink-muted")} key={phrase} role="status">
          <WarningCircleIcon className="size-3.5 shrink-0 text-attention" />
          <span className="min-w-0">
            <span className="font-medium text-ink">Can’t {phrase} yet.</span>
            {" Edit the rule to continue."}
          </span>
        </p>
      ))}
      {failure === null ? null : (
        <p className={cn(ROW, "text-destructive")} role="alert">
          {failure}
        </p>
      )}
    </div>
  );
}
