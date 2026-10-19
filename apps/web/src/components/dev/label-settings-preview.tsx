import {
  fixtureEditing,
  fixtureLabelsState,
  fixturePreview,
  initialLabels,
  type LabelSettingsState,
} from "@/components/dev/label-settings-fixtures";
import { LabelSettingsToolbar } from "@/components/dev/label-settings-toolbar";
import { useFixtureLabelActions } from "@/components/dev/use-fixture-label-actions";
import { LabelSettings } from "@/components/labels/label-settings";
import { SettingsLayout } from "@/components/settings/settings-layout";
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
      <SettingsLayout>
        <LabelSettings
          actions={actions}
          editing={fixtureEditing(state, edit)}
          initialPreview={fixturePreview(state)}
          labels={fixtureLabelsState(state, labels)}
        />
      </SettingsLayout>
      <LabelSettingsToolbar state={state} />
    </>
  );
}
