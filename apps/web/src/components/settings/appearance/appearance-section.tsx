import { List } from "@avazal/ui/components/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { themeById } from "@avazal/ui/lib/themes";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { ChatAppearanceCard } from "@/components/settings/appearance/chat-appearance-card";
import { ThemeSelect } from "@/components/settings/appearance/theme-select";
import { useThemeChoice } from "@/components/settings/appearance/use-theme-choice";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";
import { SettingsSection } from "@/components/settings/settings-section";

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
      </SettingsCard>
      <SkeletonScope loading={!loaded}>
        <ChatAppearanceCard onChange={set} preferences={preferences} />
      </SkeletonScope>
    </SettingsSection>
  );
}
