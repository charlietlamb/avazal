import { List } from "@avazal/ui/components/list/list";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { DefaultAgentMenu } from "@/components/settings/slack/default-agent-menu";
import { EmojiChoice } from "@/components/settings/slack/emoji-choice";
import {
  signalEmoji,
  VERB_ROWS,
  verbEmojiExcept,
} from "@/components/settings/slack/reaction-rows";
import { useReactionPrefs } from "@/components/settings/slack/use-reaction-prefs";

export function ReactionVerbsCard() {
  const { defaultAgent, setDefaultAgent, setTrigger, signals, triggers } =
    useReactionPrefs();
  const signalOwners = signalEmoji(signals);
  return (
    <SettingsCard title="React to act" trailing="Only your own reactions count">
      {VERB_ROWS.map((row) => (
        <List.Row key={row.key}>
          <List.Content>
            <List.Title>{row.label}</List.Title>
            <List.Description>{row.description}</List.Description>
          </List.Content>
          <SettingsLane kind="control">
            <EmojiChoice
              label={row.label}
              onChange={(emoji) => setTrigger(row.key, emoji)}
              taken={
                new Map([
                  ...signalOwners,
                  ...verbEmojiExcept(triggers, row.key),
                ])
              }
              value={triggers[row.key]}
            />
          </SettingsLane>
        </List.Row>
      ))}
      <List.Row>
        <List.Content>
          <List.Title>Default agent</List.Title>
          <List.Description>
            Who Run agent hands work to. Your last pick sticks.
          </List.Description>
        </List.Content>
        <SettingsLane kind="control">
          <DefaultAgentMenu onChange={setDefaultAgent} value={defaultAgent} />
        </SettingsLane>
      </List.Row>
    </SettingsCard>
  );
}
