import { List } from "@avazal/ui/components/list";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";

const ROWS: readonly {
  readonly description?: string;
  readonly title: string;
}[] = [
  { title: "Notification schedule" },
  {
    title: "Mobile notifications",
    description: "When you're inactive on desktop",
  },
  { title: "Email notifications" },
];

export function ProviderOnlyCard() {
  const { capabilities } = useChatDirectory();
  const label = capabilities?.linkOut?.label ?? null;
  if (label === null) {
    return null;
  }
  return (
    <SettingsCard density="relaxed">
      {ROWS.map((row) => (
        <List.Row key={row.title}>
          <List.Content>
            <List.Title>{row.title}</List.Title>
            {row.description ? (
              <List.Description>{row.description}</List.Description>
            ) : null}
          </List.Content>
          <SettingsLane kind="control">
            <LinkOutNote>Change in {label}</LinkOutNote>
          </SettingsLane>
        </List.Row>
      ))}
    </SettingsCard>
  );
}
