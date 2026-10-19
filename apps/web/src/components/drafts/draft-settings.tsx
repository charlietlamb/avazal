import { DraftsToggle } from "@/components/drafts/drafts-toggle";
import { InstructionsForm } from "@/components/drafts/instructions-form";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import type {
  DraftSettingsActions,
  DraftSettingsState,
} from "@/drafts/draft-settings-state";

export function DraftSettings({
  actions,
  state,
}: {
  readonly actions: DraftSettingsActions;
  readonly state: DraftSettingsState;
}) {
  return (
    <SettingsSection
      description="Avazal can write a reply for each email that needs one, in your voice. Gaps mark anything only you know, like a date or a price."
      section="drafts"
    >
      <SettingsQueryState
        noun="your draft settings"
        query={{
          data: state.status === "ready" ? state.settings : undefined,
          error: state.status === "error" ? state.error : null,
          refetch: actions.retry,
        }}
      >
        {(settings) => (
          <SettingsList>
            <DraftsToggle settings={settings} update={actions.update} />
            <InstructionsForm settings={settings} update={actions.update} />
          </SettingsList>
        )}
      </SettingsQueryState>
    </SettingsSection>
  );
}
