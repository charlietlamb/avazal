import { ChannelChecklist } from "@/components/settings/agents/channel-checklist";
import { ChoiceRow } from "@/components/settings/agents/choice-row";
import { ScopePicker } from "@/components/settings/api-keys/scope-picker";
import { AUDIENCE_LABELS, REACH_LABELS } from "@/settings/agents/identity-view";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

export function IdentityAccessFields({
  form,
}: {
  readonly form: IdentityForm;
}) {
  return (
    <>
      <form.Field
        name="permissions"
        validators={{
          onSubmit: ({ value }) =>
            value.length === 0
              ? "Give it access to at least one area."
              : undefined,
        }}
      >
        {(field) => (
          <ScopePicker
            onChange={field.handleChange}
            value={field.state.value}
          />
        )}
      </form.Field>
      <div className="flex flex-col divide-y divide-border-subtle rounded-lg border border-border-subtle">
        <form.Field name="reach">
          {(reach) => (
            <>
              <ChoiceRow
                description="Where it can post. Never more than you can."
                label="Reach"
                labels={REACH_LABELS}
                onChange={reach.handleChange}
                value={reach.state.value}
              />
              {reach.state.value === "Channels" ? (
                <form.Field name="conversationIds">
                  {(ids) => (
                    <ChannelChecklist
                      onChange={ids.handleChange}
                      value={ids.state.value}
                    />
                  )}
                </form.Field>
              ) : null}
            </>
          )}
        </form.Field>
        <form.Field name="audience">
          {(field) => (
            <ChoiceRow
              description="Who can wake it with @handle in Slack."
              label="Prompted by"
              labels={AUDIENCE_LABELS}
              onChange={field.handleChange}
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>
    </>
  );
}
