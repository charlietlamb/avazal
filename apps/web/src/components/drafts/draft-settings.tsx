import type { AiSettings } from "@avazal/schema/mail/ai";
import { DraftSettingsCard } from "@/components/drafts/draft-settings-card";
import { DraftSettingsEditor } from "@/components/drafts/draft-settings-editor";
import { DraftSettingsFrame } from "@/components/drafts/draft-settings-frame";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import type { DraftSettingsActions } from "@/drafts/draft-settings-state";
import type { SettingsQuery } from "@/settings/api/settings-query";

const PLACEHOLDER: AiSettings = { draftsEnabled: false, instructions: "" };

const ignore = () => undefined;

export function DraftSettings({
  actions,
  state,
}: {
  readonly actions: DraftSettingsActions;
  readonly state: SettingsQuery<AiSettings>;
}) {
  if (state.data !== undefined) {
    return (
      <DraftSettingsEditor settings={state.data} update={actions.update} />
    );
  }
  return (
    <DraftSettingsFrame dirty={false} saving={false}>
      <SettingsQueryState
        noun="your draft settings"
        placeholder={
          <DraftSettingsCard
            failed={false}
            instructions=""
            onInstructionsChange={ignore}
            onSubmit={ignore}
            settings={PLACEHOLDER}
            update={() => Promise.resolve(PLACEHOLDER)}
          />
        }
        query={state}
      >
        {ignore}
      </SettingsQueryState>
    </DraftSettingsFrame>
  );
}
