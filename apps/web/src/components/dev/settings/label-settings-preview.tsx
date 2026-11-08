import {
  LABEL_SETTINGS_STATES,
  type LabelSettingsState,
} from "@/components/dev/dev-states";
import { fixtureQuery } from "@/components/dev/mail/fixture-query";
import { PreviewStateNav } from "@/components/dev/preview-state-nav";
import {
  fixtureEditing,
  initialLabels,
} from "@/components/dev/settings/label-settings-fixtures";
import { SettingsPreviewFrame } from "@/components/dev/settings/settings-preview-frame";
import { useFixtureLabelActions } from "@/components/dev/settings/use-fixture-label-actions";
import { LabelSettings } from "@/components/labels/settings/label-settings";
import type { LabelEditTarget } from "@/labels/label-settings-state";

export function LabelSettingsPreview({
  edit,
  state,
}: {
  readonly edit: LabelEditTarget | undefined;
  readonly state: LabelSettingsState;
}) {
  const { labels, actions } = useFixtureLabelActions(initialLabels(state));
  return (
    <>
      <SettingsPreviewFrame>
        <LabelSettings
          actions={actions}
          editing={fixtureEditing(state, edit)}
          labels={fixtureQuery(state, labels)}
        />
      </SettingsPreviewFrame>
      <PreviewStateNav
        current={state}
        options={LABEL_SETTINGS_STATES}
        to="/dev/labels"
      />
    </>
  );
}
