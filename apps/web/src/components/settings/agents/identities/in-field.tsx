import type { IdentityReach } from "@avazal/schema/agents/identity";
import { FieldInfo } from "@avazal/ui/components/form/field-info";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { ChannelPicker } from "@/components/settings/agents/identities/channel-picker";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

const REACHES: Record<IdentityReach["_tag"], string> = {
  Owner: "Anywhere you can post",
  Channels: "Chosen channels",
};

export function InField({ form }: { readonly form: IdentityForm }) {
  return (
    <form.Field name="reach">
      {(reach) => (
        <LabelledRow label="In">
          <Tabs
            aria-label="In"
            className="self-start"
            size="md"
            variant="segmented"
          >
            {(Object.keys(REACHES) as IdentityReach["_tag"][]).map((tag) => (
              <Tabs.Tab
                active={tag === reach.state.value}
                key={tag}
                onClick={() => reach.handleChange(tag)}
              >
                {REACHES[tag]}
              </Tabs.Tab>
            ))}
          </Tabs>
          {reach.state.value === "Channels" ? (
            <form.Field
              name="conversationIds"
              validators={{
                onSubmit: ({ fieldApi, value }) =>
                  fieldApi.form.getFieldValue("reach") === "Channels" &&
                  value.length === 0
                    ? "Pick at least one channel."
                    : undefined,
              }}
            >
              {(ids) => (
                <>
                  <ChannelPicker
                    invalid={ids.state.meta.errors.length > 0}
                    onChange={ids.handleChange}
                    value={ids.state.value}
                  />
                  <FieldInfo field={ids} />
                </>
              )}
            </form.Field>
          ) : null}
        </LabelledRow>
      )}
    </form.Field>
  );
}
