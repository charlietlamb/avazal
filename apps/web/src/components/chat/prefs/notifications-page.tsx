import type {
  ChatPreferences,
  ChatPreferencesPatch,
} from "@avazal/schema/chat-saved";
import { Switch } from "@avazal/ui/components/switch";
import { showChatNotice } from "@/chat/chat-toasts";
import { chatNotifier } from "@/chat/notify";
import { NOTIFY_ABOUT_LABEL } from "@/chat/preference-view";
import { KeywordsField } from "@/components/chat/prefs/keywords-field";
import { PrefPageTitle } from "@/components/chat/prefs/pref-page-title";
import { ProviderOnlyCard } from "@/components/chat/prefs/provider-only-card";
import { OptionSelect } from "@/components/settings/scheduling/option-select";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";

const NOTIFY_ABOUT: readonly ChatPreferences["notifyAbout"][] = [
  "all",
  "mentions",
  "nothing",
];

const REMINDER_TIMES: readonly string[] = Array.from(
  { length: 15 },
  (_, index) => `${String(index + 6).padStart(2, "0")}:00`
);

const toggle = (
  title: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
  description?: string
) => (
  <SettingsRow
    control={
      <Switch
        aria-label={title}
        checked={checked}
        onCheckedChange={onChange}
        size="compact"
      />
    }
    description={description}
    title={title}
    variant="preferences"
  />
);

export function NotificationsPage({
  onChange,
  preferences,
}: {
  readonly onChange: (patch: ChatPreferencesPatch) => void;
  readonly preferences: ChatPreferences;
}) {
  const setDesktop = async (on: boolean) => {
    if (!on) {
      onChange({ desktopNotifications: false });
      return;
    }
    const permission = await chatNotifier().request();
    if (permission === "granted") {
      onChange({ desktopNotifications: true });
      return;
    }
    showChatNotice(
      "chat-notify-permission",
      "Notifications are blocked",
      "Allow notifications for Avazal in your browser settings."
    );
  };
  const times = REMINDER_TIMES.includes(preferences.reminderTime)
    ? REMINDER_TIMES
    : [...REMINDER_TIMES, preferences.reminderTime].toSorted();
  return (
    <>
      <PrefPageTitle
        description="These apply in Avazal only. Nothing here changes your workspace settings."
        title="Notifications"
      />
      <SettingsCard>
        {toggle(
          "Desktop notifications",
          preferences.desktopNotifications,
          (on) => {
            setDesktop(on).catch(() => undefined);
          },
          "Banners from Avazal on this computer."
        )}
        <SettingsRow
          control={
            <OptionSelect
              className="w-56"
              label={(value) => NOTIFY_ABOUT_LABEL[value]}
              name="Notify me about"
              onChange={(notifyAbout) => onChange({ notifyAbout })}
              options={NOTIFY_ABOUT}
              value={preferences.notifyAbout}
            />
          }
          description="Channels can override this from their details."
          title="Notify me about"
          variant="preferences"
        />
        {toggle(
          "Replies in threads I follow",
          preferences.threadReplies,
          (threadReplies) => onChange({ threadReplies })
        )}
        {toggle(
          "Messages from VIPs, even when paused",
          preferences.vipsWhilePaused,
          (vipsWhilePaused) => onChange({ vipsWhilePaused })
        )}
        {toggle(
          "Turn on Do Not Disturb while Avazal is open",
          preferences.dndWhileOpen,
          (dndWhileOpen) => onChange({ dndWhileOpen }),
          "Stops the same alert arriving twice, here and on your phone."
        )}
      </SettingsCard>
      <SettingsCard>
        <SettingsRow
          description="Treated like a mention. Separate with commas."
          title="Keywords"
          variant="preferences"
        >
          <KeywordsField
            keywords={preferences.keywords}
            onSave={(keywords) => onChange({ keywords })}
          />
        </SettingsRow>
        <SettingsRow
          control={
            <OptionSelect
              className="w-24"
              label={(value) => value}
              name="Default reminder time"
              onChange={(reminderTime) => onChange({ reminderTime })}
              options={times}
              value={preferences.reminderTime}
            />
          }
          title="Default reminder time"
          variant="preferences"
        />
        {toggle(
          "Show message preview in notifications",
          preferences.showPreview,
          (showPreview) => onChange({ showPreview })
        )}
      </SettingsCard>
      <ProviderOnlyCard />
    </>
  );
}
