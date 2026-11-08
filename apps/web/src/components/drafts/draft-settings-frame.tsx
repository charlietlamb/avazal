import type { ReactNode } from "react";
import { SettingsFormSection } from "@/components/settings/layout/settings-form-section";

export const DRAFT_SETTINGS_FORM = "draft-settings";

export function DraftSettingsFrame({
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
      description="Avazal writes a reply for each email that needs one, in your voice."
      dirty={dirty}
      form={DRAFT_SETTINGS_FORM}
      saving={saving}
      section="drafts"
    >
      {children}
    </SettingsFormSection>
  );
}
