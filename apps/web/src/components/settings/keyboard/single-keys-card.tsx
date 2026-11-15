import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { useEditor } from "@/components/settings/keyboard/keyboard-editor-context";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

export function SingleKeysCard() {
  const { actions, state } = useEditor();
  return (
    <SettingsCard>
      <List.Row>
        <List.Content>
          <List.Title>Single-key shortcuts</List.Title>
          <List.Description>
            Letters like E and J act on their own. Off, only shortcuts with ⌘, ⌥
            or ⌃ run.
          </List.Description>
        </List.Content>
        <SettingsLane kind="control">
          <Switch
            aria-label="Single-key shortcuts"
            checked={state.singleKeys}
            disabled={!state.loaded}
            onCheckedChange={actions.setSingleKeys}
          />
        </SettingsLane>
      </List.Row>
    </SettingsCard>
  );
}
