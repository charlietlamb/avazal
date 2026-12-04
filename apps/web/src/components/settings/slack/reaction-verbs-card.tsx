import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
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
        <List.Row key={row.key}>
          <List.Content>
            <List.Title>{row.label}</List.Title>
          </List.Content>
          <SettingsLane kind="control">
            <EmojiChoice
              label={row.label}
              onChange={(emoji) => setTrigger(row.key, emoji)}
              taken={
                new Map([...signalOwners, ...verbEmoji(triggers, row.key)])
              }
              value={triggers[row.key]}
            />
          </SettingsLane>
        </List.Row>
      ))}
      <List.Row>
        <List.Content>
          <List.Title>Default agent</List.Title>
        </List.Content>
        <SettingsLane kind="control">
          <DefaultAgentMenu onChange={setDefaultAgent} value={defaultAgent} />
        </SettingsLane>
      </List.Row>
    </SettingsFrame.Card>
  );
}
