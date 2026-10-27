import type {
  ChatPreferences,
  ChatPreferencesPatch,
} from "@avazal/schema/chat-saved";
import { List } from "@avazal/ui/components/list";
import { Switch } from "@avazal/ui/components/switch";
import { Tabs } from "@avazal/ui/components/tabs";
import { DENSITY_LABEL, NAMES_LABEL, SORT_LABEL } from "@/chat/preference-view";
import { PrefPageTitle } from "@/components/chat/prefs/pref-page-title";
import { ThemeCards } from "@/components/chat/prefs/theme-cards";
import { OptionSelect } from "@/components/settings/scheduling/option-select";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";

const DENSITIES: readonly ChatPreferences["density"][] = [
  "comfortable",
  "compact",
];

type SwitchKey = "dmsTab" | "dmAvatars" | "hideMuted";

const SIDEBAR_SWITCHES: readonly {
  readonly description?: string;
  readonly key: SwitchKey;
  readonly title: string;
}[] = [
  {
    key: "dmsTab",
    title: "Show DMs as a separate tab",
    description: "Moves direct messages out of the sidebar list.",
  },
  { key: "dmAvatars", title: "Show profile photos next to DMs" },
  { key: "hideMuted", title: "Hide muted channels" },
];

export function AppearancePage({
  onChange,
  preferences,
}: {
  readonly onChange: (patch: ChatPreferencesPatch) => void;
  readonly preferences: ChatPreferences;
}) {
  return (
    <>
      <PrefPageTitle
        description="Applies everywhere in Avazal, including Calendar and Email."
        title="Appearance"
      />
      <ThemeCards />
      <SettingsCard density="relaxed">
        <List.Row>
          <List.Content>
            <List.Title>Message density</List.Title>
          </List.Content>
          <SettingsLane kind="control">
            <Tabs aria-label="Message density" size="sm" variant="segmented">
              {DENSITIES.map((density) => (
                <Tabs.Tab
                  active={density === preferences.density}
                  key={density}
                  onClick={() => onChange({ density })}
                >
                  {DENSITY_LABEL[density]}
                </Tabs.Tab>
              ))}
            </Tabs>
          </SettingsLane>
        </List.Row>
        <List.Row>
          <List.Content>
            <List.Title>Names in messages</List.Title>
          </List.Content>
          <SettingsLane kind="control">
            <OptionSelect
              className="w-36"
              label={(value) => NAMES_LABEL[value]}
              name="Names in messages"
              onChange={(names) => onChange({ names })}
              options={["display", "full"]}
              value={preferences.names}
            />
          </SettingsLane>
        </List.Row>
      </SettingsCard>
      <div className="pt-1.5">
        <PrefPageTitle title="Sidebar" />
      </div>
      <SettingsCard density="relaxed">
        <List.Row>
          <List.Content>
            <List.Title>Sort conversations</List.Title>
          </List.Content>
          <SettingsLane kind="control">
            <OptionSelect
              className="w-28"
              label={(value) => SORT_LABEL[value]}
              name="Sort conversations"
              onChange={(sort) => onChange({ sort })}
              options={["alphabetical", "recent"]}
              value={preferences.sort}
            />
          </SettingsLane>
        </List.Row>
        {SIDEBAR_SWITCHES.map((row) => (
          <List.Row key={row.key}>
            <List.Content>
              <List.Title>{row.title}</List.Title>
              {row.description ? (
                <List.Description>{row.description}</List.Description>
              ) : null}
            </List.Content>
            <SettingsLane kind="control">
              <Switch
                aria-label={row.title}
                checked={preferences[row.key]}
                onCheckedChange={(checked) => onChange({ [row.key]: checked })}
                size="compact"
              />
            </SettingsLane>
          </List.Row>
        ))}
      </SettingsCard>
    </>
  );
}
