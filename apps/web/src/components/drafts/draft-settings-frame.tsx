import type { ReactNode } from "react";
import { SaveButton } from "@/components/settings/save-button";
import { SettingsSection } from "@/components/settings/settings-section";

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
    <SettingsSection
      actions={
        <SaveButton
          disabled={!dirty}
          form={DRAFT_SETTINGS_FORM}
          saving={saving}
        />
      }
      description="Avazal writes a reply for each email that needs one, in your voice."
      section="drafts"
    >
      {children}
    </SettingsSection>
  );
}
