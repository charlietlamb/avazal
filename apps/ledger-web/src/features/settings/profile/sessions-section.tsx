import { Button } from "@/components/controls/button";
import { Settings } from "@/features/settings/layout/settings";
import { SessionRow } from "@/features/settings/profile/session-row";
import { useSessions } from "@/features/settings/profile/use-sessions";

export function SessionsSection() {
  const sessions = useSessions();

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
