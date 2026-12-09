import { Button } from "@/ledger/components/controls/button";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { SessionRow } from "@/ledger/features/settings/sessions/session-row";
import type { Sessions } from "@/ledger/features/settings/sessions/use-sessions";

export function SessionsSection({ sessions }: { readonly sessions: Sessions }) {
  return (
    <Settings.Section
      aside={
        <Button onClick={sessions.revokeOthers} variant="outline">
          Sign out other sessions
        </Button>
      }
      title="Sessions"
    >
      {sessions.items.map((session) => (
        <SessionRow
          current={session.id === sessions.currentId}
          key={session.id}
          onRevoke={sessions.revoke}
          session={session}
        />
      ))}
    </Settings.Section>
  );
}
