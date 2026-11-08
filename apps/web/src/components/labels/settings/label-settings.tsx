import { SmartLabel, SmartLabelId } from "@avazal/schema/mail/ai";
import { LabelList } from "@/components/labels/settings/label-list";
import { LabelRow } from "@/components/labels/settings/label-row";
import { LabelSettingsEditor } from "@/components/labels/settings/label-settings-editor";
import { LabelSettingsFrame } from "@/components/labels/settings/label-settings-frame";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import type {
  LabelEditTarget,
  LabelSettingsActions,
} from "@/labels/label-settings-state";
import type { SettingsQuery } from "@/settings/api/settings-query";

const PLACEHOLDER_LABELS = [1, 2, 3].map(
  (index) =>
    new SmartLabel({
      id: SmartLabelId.make(`slbl_placeholder_${index}`),
      name: "Loading label",
      description: "Loading the description for this label",
      color: "gray",
    })
);

const ignore = () => undefined;

export function LabelSettings({
  actions,
  editing,
  labels,
}: {
  readonly actions: LabelSettingsActions;
  readonly editing: LabelEditTarget | null;
  readonly labels: SettingsQuery<readonly SmartLabel[]>;
}) {
  if (labels.data !== undefined) {
    return (
      <LabelSettingsEditor
        actions={actions}
        editing={editing}
        key={editing ?? "idle"}
        labels={labels.data}
      />
    );
  }
  return (
    <LabelSettingsFrame dirty={false} saving={false}>
      <SettingsQueryState
        noun="your labels"
        placeholder={
          <LabelList count={0}>
            {PLACEHOLDER_LABELS.map((label) => (
              <LabelRow key={label.id} label={label} onEdit={ignore} />
            ))}
          </LabelList>
        }
        query={labels}
      >
        {ignore}
      </SettingsQueryState>
    </LabelSettingsFrame>
  );
}
