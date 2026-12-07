import { SessionsPanel } from "@/ledger/features/settings/sessions/sessions-panel";
import { SessionsSection } from "@/ledger/features/settings/sessions/sessions-section";
import { useSessions } from "@/ledger/features/settings/sessions/use-sessions";

export function SessionsPage() {
  return (
    <SessionsPanel>
      <SessionsSection sessions={useSessions()} />
    </SessionsPanel>
  );
}
