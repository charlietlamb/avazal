import { SettingsEmpty } from "@/ledger/features/settings/layout/settings-empty";
import { SettingsItem } from "@/ledger/features/settings/layout/settings-item";
import { SettingsPageRoot } from "@/ledger/features/settings/layout/settings-page";
import { SettingsRow } from "@/ledger/features/settings/layout/settings-row";
import { SettingsSection } from "@/ledger/features/settings/layout/settings-section";
import { SettingsToolbar } from "@/ledger/features/settings/layout/settings-toolbar";

export const Settings = Object.assign(SettingsPageRoot, {
  Empty: SettingsEmpty,
  Item: SettingsItem,
  Row: SettingsRow,
  Section: SettingsSection,
  Toolbar: SettingsToolbar,
});
