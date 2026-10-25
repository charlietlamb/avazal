import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";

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
    <SettingsCard>
      {ROWS.map((row) => (
        <SettingsRow
          control={<LinkOutNote>Change in {label}</LinkOutNote>}
          description={row.description}
          key={row.title}
          title={row.title}
          variant="preferences"
        />
      ))}
    </SettingsCard>
  );
}
