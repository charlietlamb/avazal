import { SettingsItem } from "@/features/settings/layout/settings-item";
import { SettingsPageRoot } from "@/features/settings/layout/settings-page";
import { SettingsRow } from "@/features/settings/layout/settings-row";
import { SettingsSection } from "@/features/settings/layout/settings-section";
import { SettingsToolbar } from "@/features/settings/layout/settings-toolbar";

export const Settings = Object.assign(SettingsPageRoot, {
  Item: SettingsItem,
  Row: SettingsRow,
  Section: SettingsSection,
  Toolbar: SettingsToolbar,
});
