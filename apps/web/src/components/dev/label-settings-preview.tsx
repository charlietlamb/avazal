import type { LabelSettingsState } from "@/components/dev/dev-states";
import { fixtureQuery } from "@/components/dev/fixture-query";
import {
  fixtureEditing,
  initialLabels,
} from "@/components/dev/label-settings-fixtures";
import { LabelSettingsToolbar } from "@/components/dev/label-settings-toolbar";
import { SettingsPreviewFrame } from "@/components/dev/settings-preview-frame";
import { useFixtureLabelActions } from "@/components/dev/use-fixture-label-actions";
import { LabelSettings } from "@/components/labels/label-settings";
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
      <LabelSettingsToolbar state={state} />
    </>
  );
}
