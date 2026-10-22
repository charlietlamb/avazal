import type { AiSettings } from "@avazal/schema/mail-ai";
import { DraftSettingsCard } from "@/components/drafts/draft-settings-card";
import { DraftSettingsEditor } from "@/components/drafts/draft-settings-editor";
import { DraftSettingsFrame } from "@/components/drafts/draft-settings-frame";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import type {
  DraftSettingsActions,
  DraftSettingsState,
} from "@/drafts/draft-settings-state";

const PLACEHOLDER: AiSettings = { draftsEnabled: false, instructions: "" };

const ignore = () => undefined;

export function DraftSettings({
  actions,
  state,
}: {
  readonly actions: DraftSettingsActions;
  readonly state: DraftSettingsState;
}) {
  if (state.status === "ready") {
    return (
      <DraftSettingsEditor settings={state.settings} update={actions.update} />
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
        query={{
          data: undefined,
          error: state.status === "error" ? state.error : null,
          refetch: actions.retry,
        }}
      >
        {ignore}
      </SettingsQueryState>
    </DraftSettingsFrame>
  );
}
