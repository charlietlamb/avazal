import { useQuery } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { SettingsFrame } from "@/components/settings/layout/settings-frame";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { inboxQuery } from "@/mail/data/mail-queries";
import { DEFAULT_TAB } from "@/mail/inbox/tabs";

const INBOX_VIEW = { tab: DEFAULT_TAB } as const;

export function SettingsShell() {
  const user = useSessionUser();
  const { data: page } = useQuery(inboxQuery(INBOX_VIEW));
  return (
    <SettingsFrame page={page ?? null} user={user}>
      <Outlet />
    </SettingsFrame>
  );
}
