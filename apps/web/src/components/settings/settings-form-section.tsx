import type { ReactNode } from "react";
import { SaveButton } from "@/components/settings/save-button";
import { SettingsSection } from "@/components/settings/settings-section";
import type { SettingsSectionId } from "@/settings/settings-sections";

export function SettingsFormSection({
  children,
  description,
  dirty,
  form,
  saving,
  section,
}: {
  readonly children: ReactNode;
  readonly description: string;
  readonly dirty: boolean;
  readonly form: string;
  readonly saving: boolean;
  readonly section: SettingsSectionId;
}) {
  return (
    <SettingsSection
      actions={<SaveButton disabled={!dirty} form={form} saving={saving} />}
      description={description}
      section={section}
    >
      {children}
    </SettingsSection>
  );
}
