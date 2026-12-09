import { EXTERNAL_SENDER } from "@avazal/schema/ambient/triggers/trigger";
import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import { WarningCircleIcon } from "@phosphor-icons/react";
import type { WhenSources } from "@/triggers/trigger-model";
import type { TriggerCompose } from "@/triggers/use-trigger-compose";
import { findSource } from "@/triggers/when-values";

const readsCustomers = (when: WhenSources) =>
  findSource(when, "Message")?.conditions.some(
    ({ fieldId, op }) =>
      fieldId === "from" &&
      (op._tag === "Is" || op._tag === "IsNot") &&
      op.values.includes(EXTERNAL_SENDER)
  );

export function ComposeNotes({
  compose,
}: {
  readonly compose: TriggerCompose;
}) {
  const { actions, state } = compose;
  const instead = state.values.routes.some(({ _tag }) => _tag === "Me");
  const { failure } = state;
  const guessed = readsCustomers(state.values.when);
  if (failure === null && state.unsupported.length === 0 && !guessed) {
    return null;
  }
  return (
    <ComposerFrame.Notes data-design="compose-notes">
      {guessed ? (
        <ComposerFrame.Note role="status" tone="muted">
          “Customers” means anyone outside your team. Name people to narrow it.
        </ComposerFrame.Note>
      ) : null}
      {state.unsupported.map((phrase) => (
        <ComposerFrame.Note key={phrase} role="status" tone="muted">
          <WarningCircleIcon className="size-3.5 shrink-0 text-attention" />
          <span className="min-w-0 flex-1">
            <span className="font-medium text-ink">Can’t {phrase} yet.</span>
            {instead ? (
              <span className="text-ink-secondary">
                {" "}
                You’ll get it as an Avazal message instead.
              </span>
            ) : null}
          </span>
          <ComposerFrame.NoteAction onClick={() => actions.dismiss(phrase)}>
            Got it
          </ComposerFrame.NoteAction>
        </ComposerFrame.Note>
      ))}
      {failure === null ? null : (
        <ComposerFrame.Note role="alert" tone="destructive">
          {failure}
        </ComposerFrame.Note>
      )}
    </ComposerFrame.Notes>
  );
}
