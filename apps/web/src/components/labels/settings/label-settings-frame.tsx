import type { ReactNode } from "react";
import { LABEL_FORM } from "@/components/labels/settings/label-edit-row";
import { SettingsFormSection } from "@/components/settings/layout/settings-form-section";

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
    <SettingsFormSection
      description="New email that matches a description gets the label."
      dirty={dirty}
      form={LABEL_FORM}
      saving={saving}
      section="labels"
    >
      {children}
    </SettingsFormSection>
  );
}
