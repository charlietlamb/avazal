import type { IdentityReach } from "@avazal/schema/agents/identity";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { ChannelChecklist } from "@/components/settings/agents/identities/channel-checklist";
import { LabelledRow } from "@/components/settings/agents/identities/labelled-row";
import { PickerTrigger } from "@/components/settings/agents/identities/picker-trigger";
import { reachLabel } from "@/settings/agents/identity-view";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

const REACHES: Record<IdentityReach["_tag"], string> = {
  Owner: "Anywhere you can post",
  Channels: "Chosen channels",
};

export function InField({ form }: { readonly form: IdentityForm }) {
  return (
    <form.Field name="reach">
      {(reach) => (
        <form.Field name="conversationIds">
          {(ids) => (
            <LabelledRow label="In">
              <Popover>
                <PopoverTrigger
                  render={
                    <PickerTrigger
                      aria-label="In"
                      label={reachLabel(
                        reach.state.value,
                        ids.state.value.length
                      )}
                    />
                  }
                />
                <PopoverContent align="start" className="w-80 p-2">
                  <Tabs aria-label="Reach" size="md" variant="segmented">
                    {(Object.keys(REACHES) as IdentityReach["_tag"][]).map(
                      (tag) => (
                        <Tabs.Tab
                          active={tag === reach.state.value}
                          key={tag}
                          onClick={() => reach.handleChange(tag)}
                        >
                          {REACHES[tag]}
                        </Tabs.Tab>
                      )
                    )}
                  </Tabs>
                  {reach.state.value === "Channels" ? (
                    <ChannelChecklist
                      onChange={ids.handleChange}
                      value={ids.state.value}
                    />
                  ) : null}
                </PopoverContent>
              </Popover>
            </LabelledRow>
          )}
        </form.Field>
      )}
    </form.Field>
  );
}
