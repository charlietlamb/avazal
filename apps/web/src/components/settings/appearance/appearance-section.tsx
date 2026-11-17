import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { themeById } from "@avazal/ui/lib/theme/themes";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { ChatAppearanceCard } from "@/components/settings/appearance/chat-appearance-card";
import { ThemeSelect } from "@/components/settings/appearance/theme-select";
import { useThemeChoice } from "@/components/settings/appearance/use-theme-choice";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { tabsAvailable } from "@/tabs/bar/use-show-tabs";

export function AppearanceSection() {
  const { loaded, preferences, set } = useChatPreferences();
  const { choice } = useThemeChoice();
  return (
    <SettingsSection
      description="Choose your theme and how conversations are displayed. Changes save as you make them."
      section="appearance"
    >
      <SettingsCard>
        <List.Row>
          <List.Content>
            <List.Title>Theme</List.Title>
            <List.Description>
              {themeById(choice)?.credit ?? "Applies everywhere in Avazal."}
            </List.Description>
          </List.Content>
          <SettingsLane kind="control">
            <ThemeSelect />
          </SettingsLane>
        </List.Row>
        {tabsAvailable ? (
          <List.Row>
            <List.Content>
              <List.Title>Show tabs</List.Title>
              <List.Description>
                Open tabs appear in the bar at the top of the window.
              </List.Description>
            </List.Content>
            <SettingsLane kind="control">
              <Switch
                aria-label="Show tabs"
                checked={preferences.showTabs}
                disabled={!loaded}
                onCheckedChange={(showTabs) => set({ showTabs })}
              />
            </SettingsLane>
          </List.Row>
        ) : null}
      </SettingsCard>
      <SkeletonScope loading={!loaded}>
        <ChatAppearanceCard onChange={set} preferences={preferences} />
      </SkeletonScope>
    </SettingsSection>
  );
}
