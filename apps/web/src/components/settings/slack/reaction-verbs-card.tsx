import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SettingsControlRow } from "@/components/settings/layout/settings-control-row";
import { DefaultAgentMenu } from "@/components/settings/slack/default-agent-menu";
import { EmojiChoice } from "@/components/settings/slack/emoji-choice";
import {
  signalEmoji,
  VERB_ROWS,
  verbEmoji,
} from "@/components/settings/slack/reaction-rows";
import { useReactionPrefs } from "@/components/settings/slack/use-reaction-prefs";

export function ReactionVerbsCard() {
  const { defaultAgent, setDefaultAgent, setTrigger, signals, triggers } =
    useReactionPrefs();
  const signalOwners = signalEmoji(signals);
  return (
    <SettingsFrame.Card title="React to act">
      {VERB_ROWS.map((row) => (
        <SettingsControlRow key={row.key} title={row.label}>
          <EmojiChoice
            label={row.label}
            onChange={(emoji) => setTrigger(row.key, emoji)}
            taken={new Map([...signalOwners, ...verbEmoji(triggers, row.key)])}
            value={triggers[row.key]}
          />
        </SettingsControlRow>
      ))}
      <SettingsControlRow title="Default agent">
        <DefaultAgentMenu onChange={setDefaultAgent} value={defaultAgent} />
      </SettingsControlRow>
    </SettingsFrame.Card>
  );
}
