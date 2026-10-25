import type {
  ChatPreferences,
  ChatPreferencesPatch,
} from "@avazal/schema/chat-saved";
import { Switch } from "@avazal/ui/components/switch";
import { DENSITY_LABEL, NAMES_LABEL, SORT_LABEL } from "@/chat/preference-view";
import { PrefPageTitle } from "@/components/chat/prefs/pref-page-title";
import { SegmentedSwitch } from "@/components/chat/prefs/segmented-switch";
import { ThemeCards } from "@/components/chat/prefs/theme-cards";
import { OptionSelect } from "@/components/settings/scheduling/option-select";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";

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
      <SettingsCard>
        <SettingsRow
          control={
            <SegmentedSwitch
              label="Message density"
              labels={DENSITY_LABEL}
              onChange={(density) => onChange({ density })}
              options={["comfortable", "compact"]}
              value={preferences.density}
            />
          }
          title="Message density"
          variant="preferences"
        />
        <SettingsRow
          control={
            <OptionSelect
              className="w-36"
              label={(value) => NAMES_LABEL[value]}
              name="Names in messages"
              onChange={(names) => onChange({ names })}
              options={["display", "full"]}
              value={preferences.names}
            />
          }
          title="Names in messages"
          variant="preferences"
        />
      </SettingsCard>
      <div className="pt-1.5">
        <PrefPageTitle title="Sidebar" />
      </div>
      <SettingsCard>
        <SettingsRow
          control={
            <OptionSelect
              className="w-28"
              label={(value) => SORT_LABEL[value]}
              name="Sort conversations"
              onChange={(sort) => onChange({ sort })}
              options={["alphabetical", "recent"]}
              value={preferences.sort}
            />
          }
          title="Sort conversations"
          variant="preferences"
        />
        {SIDEBAR_SWITCHES.map((row) => (
          <SettingsRow
            control={
              <Switch
                aria-label={row.title}
                checked={preferences[row.key]}
                onCheckedChange={(checked) => onChange({ [row.key]: checked })}
                size="compact"
              />
            }
            description={row.description}
            key={row.key}
            title={row.title}
            variant="preferences"
          />
        ))}
      </SettingsCard>
    </>
  );
}
