import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import { agentOptions } from "@/agents/composer/agent-choices";
import { BODY_TEXT } from "@/components/mail/compose/compose-body";
import {
  ComposeField,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/mail/compose/compose-field";
import { CARD } from "@/components/mail/drafts/draft-card";
import { LeaveGuard } from "@/components/settings/forms/leave-guard";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { PastMatches } from "@/components/triggers/editor/past-matches";
import { TriggerWhen } from "@/components/triggers/editor/trigger-when";
import { matchesQueryOf } from "@/triggers/past-matches";
import { draftOf, type TriggerValues } from "@/triggers/trigger-draft";
import { useTriggerForm } from "@/triggers/use-trigger-form";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";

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
        className={cn(CARD, "w-160 max-w-full shrink-0")}
        data-design="trigger-editor"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <LeaveGuard unsaved={dirty && !saving} />
        <form.Field name="name">
          {(field) => (
            <ComposeField>
              <label className={FIELD_LABEL} htmlFor="trigger-name">
                Name
              </label>
              <input
                autoFocus={id === null}
                className={FIELD_INPUT}
                id="trigger-name"
                onChange={(event) =>
                  field.handleChange(event.currentTarget.value)
                }
                placeholder="Name this trigger"
                value={field.state.value}
              />
            </ComposeField>
          )}
        </form.Field>
        <ComposeField className="py-2">
          <span className={FIELD_LABEL}>When</span>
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
        </ComposeField>
        <ComposeField>
          <span className={FIELD_LABEL}>Agent</span>
          <form.Field name="agent">
            {(field) => (
              <AgentPicker
                onChange={field.handleChange}
                options={options}
                value={field.state.value}
              />
            )}
          </form.Field>
        </ComposeField>
        <form.Field name="prompt">
          {(field) => (
            <textarea
              aria-label="Prompt"
              className={cn(BODY_TEXT, "min-h-28")}
              onChange={(event) =>
                field.handleChange(event.currentTarget.value)
              }
              placeholder="What should the agent do?"
              value={field.state.value}
            />
          )}
        </form.Field>
        <div className="flex items-center gap-0.5 pr-2 pb-2.5 pl-2.5">
          <Button
            className="mr-1"
            disabled={!ready || saving}
            size="mail"
            type="submit"
            variant="brand"
          >
            {saving ? "Saving…" : "Save"}
          </Button>
          <Link
            className={buttonVariants({ variant: "quiet", size: "mail" })}
            to="/settings/triggers"
          >
            Cancel
          </Link>
          {failure === null ? null : (
            <p
              className="min-w-0 flex-1 truncate pl-1.5 text-destructive text-xs leading-4"
              role="alert"
            >
              {failure}
            </p>
          )}
        </div>
      </form>
      {matches === null ? null : (
        <PastMatches channels={channels} people={people} query={matches} />
      )}
    </>
  );
}
