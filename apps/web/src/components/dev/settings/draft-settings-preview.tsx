import { useState } from "react";
import {
  DRAFT_SETTINGS_STATES,
  type DraftSettingsFixture,
} from "@/components/dev/dev-states";
import { fixtureQuery } from "@/components/dev/mail/fixture-query";
import { PreviewStateNav } from "@/components/dev/preview-state-nav";
import {
  fixtureDraftSettingsActions,
  initialDraftSettings,
} from "@/components/dev/settings/draft-settings-fixtures";
import { SettingsPreviewFrame } from "@/components/dev/settings/settings-preview-frame";
import { DraftSettings } from "@/components/drafts/draft-settings";

export function DraftSettingsPreview({
  state,
}: {
  readonly state: DraftSettingsFixture;
}) {
  const [settings, setSettings] = useState(() => initialDraftSettings(state));
  return (
    <>
      <SettingsPreviewFrame>
        <DraftSettings
          actions={fixtureDraftSettingsActions(state, settings, setSettings)}
          state={fixtureQuery(state, settings)}
        />
      </SettingsPreviewFrame>
      <PreviewStateNav
        current={state}
        options={DRAFT_SETTINGS_STATES}
        to="/dev/drafts"
      />
    </>
  );
}
