import {
  TRIGGER_NAME_MAX,
  type TriggerScope,
  watchingUpdates,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import { agentOptions } from "@/agents/composer/agent-choices";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { BODY_TEXT } from "@/components/mail/compose/compose-body";
import {
  ComposeField,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/mail/compose/compose-field";
import { LeaveGuard } from "@/components/settings/forms/leave-guard";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { NextSlots } from "@/components/triggers/editor/next-slots";
import { PastMatches } from "@/components/triggers/editor/past-matches";
import { ReadsField } from "@/components/triggers/editor/reads-field";
import { RoutesField } from "@/components/triggers/editor/routes-field";
import { ScheduleWhen } from "@/components/triggers/editor/schedule-when";
import { ScopeField } from "@/components/triggers/editor/scope-field";
import { TriggerWhen } from "@/components/triggers/editor/trigger-when";
import { WhenKindSwitch } from "@/components/triggers/editor/when-kind-switch";
import { matchesQueryOf } from "@/triggers/past-matches";
import {
  draftOf,
  type TriggerValues,
  withScope,
} from "@/triggers/trigger-draft";
import { useTriggerForm } from "@/triggers/use-trigger-form";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";

const ALL_SCOPES: readonly TriggerScope[] = ["personal", "team"];

const PERSONAL_ONLY: readonly TriggerScope[] = ["personal"];

export function TriggerEditor({
  id,
  ownerId,
  values,
}: {
  readonly id: TriggerId | null;
  readonly ownerId: string | null;
  readonly values: TriggerValues;
}) {
  const { admin, credentials, zoneOf } = useTriggerMeta();
  const zone = zoneOf(ownerId);
  const { failure, form } = useTriggerForm({ id, values });
  const scope = useStore(form.store, (state) => state.values.scope);
  const kind = useStore(form.store, (state) => state.values.kind);
  const { byId, channels, fields, lists, names, people } =
    useTriggerFields(scope);
  const dirty = useStore(form.store, (state) => state.isDirty);
  const saving = useStore(form.store, (state) => state.isSubmitting);
  const ready = useStore(form.store, (state) => draftOf(state.values) !== null);
  const conditions = useStore(form.store, (state) => state.values.conditions);
  const schedule = useStore(form.store, (state) => state.values.schedule);
  const matches = kind === "message" ? matchesQueryOf(id, conditions) : null;
  const shared = credentials.filter((credential) => credential.shared);
  const options = agentOptions(scope === "personal" ? credentials : shared);
  return (
    <>
      <form
        className={cn(COMPOSER_CARD, "relative w-160 max-w-full shrink-0")}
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
                aria-describedby="trigger-name-cap"
                autoFocus={id === null}
                className={FIELD_INPUT}
                id="trigger-name"
                maxLength={TRIGGER_NAME_MAX}
                onChange={(event) =>
                  field.handleChange(event.currentTarget.value)
                }
                placeholder="Name this trigger"
                value={field.state.value}
              />
              <span
                className={cn(
                  "shrink-0 text-ink-faint text-xs leading-4",
                  field.state.value.length < TRIGGER_NAME_MAX && "invisible"
                )}
                id="trigger-name-cap"
              >
                {TRIGGER_NAME_MAX} characters max
              </span>
            </ComposeField>
          )}
        </form.Field>
        <ComposeField>
          <span className={FIELD_LABEL}>Scope</span>
          <form.Field name="scope">
            {(field) => (
              <ScopeField
                onChange={(next) => {
                  const scoped = withScope(
                    form.state.values,
                    next,
                    shared.map((credential) => credential.id)
                  );
                  field.handleChange(scoped.scope);
                  form.setFieldValue("agent", scoped.agent);
                  form.setFieldValue("conditions", scoped.conditions);
                }}
                scope={field.state.value}
                scopes={admin ? ALL_SCOPES : PERSONAL_ONLY}
              />
            )}
          </form.Field>
        </ComposeField>
        <ComposeField className="items-start pt-2.5 pb-3">
          <span className={cn(FIELD_LABEL, "pt-1.5")}>When</span>
          <span className="flex min-w-0 flex-1 flex-col gap-2.5">
            <form.Field name="kind">
              {(field) => (
                <WhenKindSwitch
                  kind={field.state.value}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
            {kind === "message" ? (
              <form.Field name="conditions">
                {(field) => (
                  <TriggerWhen
                    byId={byId}
                    fields={fields}
                    onChange={field.handleChange}
                    when={field.state.value}
                  />
                )}
              </form.Field>
            ) : (
              <form.Field name="schedule">
                {(field) => (
                  <ScheduleWhen
                    onChange={field.handleChange}
                    schedule={field.state.value}
                    zone={zone}
                  />
                )}
              </form.Field>
            )}
          </span>
        </ComposeField>
        {kind === "schedule" ? (
          <ComposeField>
            <span className={FIELD_LABEL}>Reads</span>
            <form.Field name="schedule">
              {(field) => (
                <ReadsField
                  channels={channels}
                  onChange={(reads) =>
                    field.handleChange({ ...field.state.value, reads })
                  }
                  reads={field.state.value.reads}
                />
              )}
            </form.Field>
          </ComposeField>
        ) : null}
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
        <ComposeField className="items-start pt-2.5 pb-3">
          <span className={cn(FIELD_LABEL, "pt-0.5")}>Reports</span>
          <form.Field name="routes">
            {(field) => (
              <RoutesField
                channels={channels}
                kind={kind}
                lists={lists}
                names={names}
                onChange={(routes) => {
                  field.handleChange(routes);
                  form.setFieldValue("conditions", (current) =>
                    watchingUpdates(current, routes)
                  );
                }}
                routes={field.state.value}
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
      {kind === "schedule" && zone !== null ? (
        <NextSlots schedule={schedule} zone={zone} />
      ) : null}
    </>
  );
}
