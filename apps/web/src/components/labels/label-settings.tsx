import { SmartLabel, SmartLabelId } from "@avazal/schema/mail-ai";
import { LabelList } from "@/components/labels/label-list";
import { LabelRow } from "@/components/labels/label-row";
import { LabelSettingsEditor } from "@/components/labels/label-settings-editor";
import { LabelSettingsFrame } from "@/components/labels/label-settings-frame";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import type {
  LabelEditTarget,
  LabelSettingsActions,
  LabelsState,
} from "@/labels/label-settings-state";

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
  readonly labels: LabelsState;
}) {
  if (labels.status === "ready") {
    return (
      <LabelSettingsEditor
        actions={actions}
        editing={editing}
        key={editing ?? "idle"}
        labels={labels.labels}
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
        query={{
          data: undefined,
          error: labels.status === "error" ? labels.error : null,
          refetch: actions.retry,
        }}
      >
        {ignore}
      </SettingsQueryState>
    </LabelSettingsFrame>
  );
}
