import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import type { ReactNode } from "react";
import {
  type SettingsSectionId,
  settingsSection,
} from "@/settings/settings-sections";

export function SettingsSection({
  actions,
  children,
  description,
  section,
}: {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly description?: string;
  readonly section: SettingsSectionId;
}) {
  const { label } = settingsSection(section);
  return (
    <SettingsFrame.Section>
      <SettingsFrame.Header>
        <SettingsFrame.Heading>
          <SettingsFrame.Title>{label}</SettingsFrame.Title>
          {description ? (
            <SettingsFrame.Description>{description}</SettingsFrame.Description>
          ) : null}
        </SettingsFrame.Heading>
        {actions ? (
          <SettingsFrame.Actions>{actions}</SettingsFrame.Actions>
        ) : null}
      </SettingsFrame.Header>
      {children}
    </SettingsFrame.Section>
  );
}
