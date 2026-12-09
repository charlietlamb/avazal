import {
  type TriggerScope,
  watchingUpdates,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { TRIGGER_NAME_MAX } from "@avazal/triggers/schema/trigger-text";
import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { COMPOSER_CARD } from "@avazal/ui/lib/styles/composer-card-styles";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import { agentOptions } from "@/agents/composer/agent-choices";
import {
  ComposeField,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/mail/compose/compose-field";
import { LeaveGuard } from "@/components/settings/forms/leave-guard";
import { AgentPicker } from "@/components/triggers/editor/agent-picker";
import { NextSlots } from "@/components/triggers/editor/next-slots";
import { PastMatches } from "@/components/triggers/editor/past-matches";
import { PromptField } from "@/components/triggers/editor/prompt-field";
import { ReadsField } from "@/components/triggers/editor/reads-field";
import { RoutesField } from "@/components/triggers/editor/routes-field";
import { ScopeField } from "@/components/triggers/editor/scope-field";
import { TriggerWhen } from "@/components/triggers/editor/trigger-when";
import { WhenMenu } from "@/components/triggers/when/when-menu";
import { matchesQueryOf } from "@/triggers/past-matches";
import { type TriggerValues, withScope } from "@/triggers/trigger-draft";
import { workspaceRoutes } from "@/triggers/trigger-routes";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { useTriggerForm } from "@/triggers/use-trigger-form";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";
import {
  findSource,
  type WhenValues,
  withSource,
} from "@/triggers/when-values";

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
  const { draftOf, features, paths } = useTriggersBackend();
  const { admin, credentials, zoneOf } = useTriggerMeta();
  const zone = zoneOf(ownerId);
  const { failure, form } = useTriggerForm({ id, values });
  const scope = useStore(form.store, (state) => state.values.scope);
  const when = useStore(form.store, (state) => state.values.when);
  const { byId, channels, fields, lists, names, people } =
    useTriggerFields(scope);
  const dirty = useStore(form.store, (state) => state.isDirty);
  const saving = useStore(form.store, (state) => state.isSubmitting);
  const ready = useStore(form.store, (state) => draftOf(state.values) !== null);
  const message = findSource(when, "Message");
  const schedule = findSource(when, "Schedule");
  const matches = matchesQueryOf(id, when);
  const options = agentOptions(credentials);
  const setWhen = (next: WhenValues) => form.setFieldValue("when", next);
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
        {features.has("team") ? (
          <ComposeField>
            <span className={FIELD_LABEL}>Scope</span>
            <form.Field name="scope">
              {(field) => (
                <ScopeField
                  onChange={(next) => {
                    const scoped = withScope(
                      form.state.values,
                      next,
                      credentials.flatMap(({ id, shared }) =>
                        shared ? [id] : []
                      )
                    );
                    field.handleChange(scoped.scope);
                    form.setFieldValue("agent", scoped.agent);
                    setWhen(scoped.when);
                  }}
                  scope={field.state.value}
                  scopes={admin ? ALL_SCOPES : PERSONAL_ONLY}
                />
              )}
            </form.Field>
          </ComposeField>
        ) : null}
        <ComposeField>
          <span className={FIELD_LABEL}>When</span>
          <WhenMenu onChange={setWhen} scope={scope} when={when} />
        </ComposeField>
        {message === undefined ? null : (
          <ComposeField className="items-start pt-2.5 pb-3">
            <span className={cn(FIELD_LABEL, "pt-1.5")}>Filters</span>
            <TriggerWhen
              byId={byId}
              fields={fields}
              onChange={(conditions) =>
                setWhen(withSource(when, { ...message, conditions }))
              }
              when={message.conditions}
            />
          </ComposeField>
        )}
        {schedule === undefined ? null : (
          <ComposeField>
            <span className={FIELD_LABEL}>Reads</span>
            <ReadsField
              channels={channels}
              onChange={(reads) =>
                setWhen(withSource(when, { ...schedule, reads }))
              }
              reads={schedule.reads}
            />
          </ComposeField>
        )}
        {features.has("agents") ? (
          <ComposeField>
            <span className={FIELD_LABEL}>Agent</span>
            <form.Field name="agent">
              {(field) => (
                <AgentPicker
                  onChange={field.handleChange}
                  options={options}
                  scope={scope}
                  value={field.state.value}
                />
              )}
            </form.Field>
          </ComposeField>
        ) : null}
        {features.has("routes") ? (
          <ComposeField className="items-start pt-2.5 pb-3">
            <span className={cn(FIELD_LABEL, "pt-0.5")}>Reports</span>
            <form.Field name="routes">
              {(field) => (
                <RoutesField
                  channels={channels}
                  lists={lists}
                  names={names}
                  onChange={(routes) => {
                    field.handleChange(routes);
                    if (message !== undefined) {
                      setWhen(
                        withSource(when, {
                          ...message,
                          conditions: watchingUpdates(
                            message.conditions,
                            workspaceRoutes(routes)
                          ),
                        })
                      );
                    }
                  }}
                  routes={field.state.value}
                  when={when}
                />
              )}
            </form.Field>
          </ComposeField>
        ) : null}
        <form.Field name="prompt">
          {(field) => (
            <PromptField
              initial={field.state.value}
              onChange={field.handleChange}
              scope={scope}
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
            to={paths.list}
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
      {schedule !== undefined && zone !== null ? (
        <NextSlots schedule={schedule} zone={zone} />
      ) : null}
    </>
  );
}
