import type { ReactNode } from "react";
import { LABEL_FORM } from "@/components/labels/label-edit-row";
import { SaveButton } from "@/components/settings/save-button";
import { SettingsSection } from "@/components/settings/settings-section";

export function LabelSettingsFrame({
  children,
  dirty,
  saving,
}: {
  readonly children: ReactNode;
  readonly dirty: boolean;
  readonly saving: boolean;
}) {
  return (
    <SettingsSection
      actions={
        <SaveButton disabled={!dirty} form={LABEL_FORM} saving={saving} />
      }
      description="New email that matches a description gets the label."
      section="labels"
    >
      {children}
    </SettingsSection>
  );
}
