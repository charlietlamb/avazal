import { useQuery } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { SettingsFrame } from "@/components/settings/layout/settings-frame";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { inboxQuery } from "@/mail/data/mail-queries";
import { DEFAULT_TAB } from "@/mail/inbox/tabs";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

const INBOX_VIEW = { tab: DEFAULT_TAB } as const;

export function SettingsShell() {
  const user = useSessionUser();
  const { gmail } = useWorkspaceFeatures();
  const { data: page } = useQuery({
    ...inboxQuery(INBOX_VIEW),
    enabled: gmail,
  });
  return (
    <SettingsFrame page={page ?? null} user={user}>
      <Outlet />
    </SettingsFrame>
  );
}
