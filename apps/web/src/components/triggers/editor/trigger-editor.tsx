import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Button } from "@avazal/ui/components/buttons/button";
import { Input } from "@avazal/ui/components/inputs/input";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { useStore } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { agentOptions } from "@/agents/composer/agent-choices";
import { LeaveGuard } from "@/components/settings/forms/leave-guard";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { PastMatches } from "@/components/triggers/editor/past-matches";
import { TriggerWhen } from "@/components/triggers/editor/trigger-when";
import { matchesQueryOf } from "@/triggers/past-matches";
import { draftOf, type TriggerValues } from "@/triggers/trigger-draft";
import { useTriggerForm } from "@/triggers/use-trigger-form";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";

const LABEL = "w-23 shrink-0 text-ink-faint text-label leading-4.5";

function Line({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="flex min-h-5 items-center gap-1.5">
      <span className={LABEL}>{label}</span>
      {children}
    </div>
  );
}

export function TriggerEditor({
  id,
  values,
}: {
  readonly id: TriggerId | null;
  readonly values: TriggerValues;
}) {
  const { credentials } = useTriggerMeta();
  const { byId, channels, fields, people } = useTriggerFields(values.scope);
  const { failure, form } = useTriggerForm({ id, values });
  const dirty = useStore(form.store, (state) => state.isDirty);
  const saving = useStore(form.store, (state) => state.isSubmitting);
  const ready = useStore(form.store, (state) => draftOf(state.values) !== null);
  const when = useStore(form.store, (state) => state.values.when);
  const matches = matchesQueryOf(id, when);
  const options = agentOptions(
    credentials.filter(
      (credential) => values.scope === "personal" || credential.shared
    )
  );
  return (
    <>
      <form
        className="flex w-160 max-w-full shrink-0 flex-col rounded-lg bg-tab shadow-frame"
        data-design="trigger-editor"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <LeaveGuard unsaved={dirty && !saving} />
        <div className="flex p-3.5 shadow-rule">
          <form.Field name="name">
            {(field) => (
              <Input
                aria-label="Name"
                autoFocus={id === null}
                className="font-medium text-label"
                onChange={(event) =>
                  field.handleChange(event.currentTarget.value)
                }
                placeholder="Name this trigger"
                value={field.state.value}
              />
            )}
          </form.Field>
        </div>
        <div className="flex flex-col gap-3 px-3.5 py-4">
          <Line label="When">
            <form.Field name="when">
              {(field) => (
                <TriggerWhen
                  byId={byId}
                  fields={fields}
                  onChange={field.handleChange}
                  when={field.state.value}
                />
              )}
            </form.Field>
          </Line>
          <Line label="Then send to">
            <form.Field name="agent">
              {(field) => (
                <AgentPicker
                  onChange={field.handleChange}
                  options={options}
                  value={field.state.value}
                />
              )}
            </form.Field>
          </Line>
          <form.Field name="prompt">
            {(field) => (
              <Textarea
                aria-label="Prompt"
                className="ml-24.5 min-h-22 w-auto px-2.5 text-label"
                onChange={(event) =>
                  field.handleChange(event.currentTarget.value)
                }
                placeholder="What should the agent do?"
                value={field.state.value}
              />
            )}
          </form.Field>
        </div>
        <div className="flex items-center justify-end gap-2 px-3.5 py-3 shadow-[inset_0_var(--line-width)_0_var(--divider-subtle)]">
          {failure === null ? null : (
            <p className="mr-auto text-destructive text-xs" role="alert">
              {failure}
            </p>
          )}
          <Link
            className="flex h-7 items-center rounded-control px-2.5 font-medium text-ink-body text-xs shadow-line hover:bg-alpha-4"
            to="/settings/triggers"
          >
            Cancel
          </Link>
          <Button
            className="px-2.5 font-semibold text-xs"
            disabled={!ready || saving}
            size="mail"
            type="submit"
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
      {matches === null ? null : (
        <PastMatches channels={channels} people={people} query={matches} />
      )}
    </>
  );
}
