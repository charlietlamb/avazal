import type { SmartLabel } from "@avazal/schema/mail-ai";
import { LabelEditorDialog } from "@/components/labels/label-editor-dialog";
import { LabelListEmpty } from "@/components/labels/label-list-empty";
import { LabelRow } from "@/components/labels/label-row";
import { SettingsList } from "@/components/settings/settings-list";
import type {
  LabelEditTarget,
  LabelSettingsActions,
  PreviewResult,
} from "@/labels/label-settings-state";

export function LabelSettingsBody({
  actions,
  editing,
  initialPreview,
  labels,
}: {
  readonly actions: LabelSettingsActions;
  readonly editing: LabelEditTarget | null;
  readonly initialPreview: PreviewResult | null;
  readonly labels: readonly SmartLabel[];
}) {
  return (
    <>
      {labels.length === 0 ? (
        <LabelListEmpty onCreate={() => actions.edit("new")} />
      ) : (
        <SettingsList>
          {labels.map((label) => (
            <LabelRow
              key={label.id}
              label={label}
              onEdit={() => actions.edit(label.id)}
            />
          ))}
        </SettingsList>
      )}
      <LabelEditorDialog
        actions={actions}
        editing={editing}
        initialPreview={initialPreview}
        labels={labels}
      />
    </>
  );
}
