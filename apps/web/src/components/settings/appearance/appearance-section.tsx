import { List } from "@avazal/ui/components/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { ChatAppearanceCard } from "@/components/settings/appearance/chat-appearance-card";
import { OptionSelect } from "@/components/settings/scheduling/option-select";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";
import { SettingsSection } from "@/components/settings/settings-section";

const subscribe = () => () => undefined;
const client = () => true;
const server = () => false;

const THEMES = { system: "System", light: "Light", dark: "Dark" } as const;

export function AppearanceSection() {
  const { loaded, preferences, set } = useChatPreferences();
  const { theme, setTheme } = useTheme();
  const hydrated = useSyncExternalStore(subscribe, client, server);
  const selected =
    hydrated && (theme === "light" || theme === "dark") ? theme : "system";
  return (
    <SettingsSection
      description="Choose your theme and how conversations are displayed. Changes save as you make them."
      section="appearance"
    >
      <SettingsCard>
        <List.Row>
          <List.Content>
            <List.Title>Theme</List.Title>
            <List.Description>Applies everywhere in Avazal.</List.Description>
          </List.Content>
          <SettingsLane kind="control">
            <OptionSelect
              label={(value) => THEMES[value]}
              name="Theme"
              onChange={setTheme}
              options={["system", "light", "dark"]}
              value={selected}
            />
          </SettingsLane>
        </List.Row>
      </SettingsCard>
      <SkeletonScope loading={!loaded}>
        <ChatAppearanceCard onChange={set} preferences={preferences} />
      </SkeletonScope>
    </SettingsSection>
  );
}
