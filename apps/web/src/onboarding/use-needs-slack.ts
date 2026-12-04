import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import { chatProvidersQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { mailboxesQuery } from "@/settings/api/settings-queries";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

const UNGATED = [WORKSPACE_PATHS.acceptInvite];

export function useNeedsSlack(signedIn: boolean) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const enabled =
    signedIn && !UNGATED.some((prefix) => pathname.startsWith(prefix));
  const providers = useQuery({ ...chatProvidersQuery, enabled });
  const workspaces = useQuery({ ...workspacesQuery, enabled });
  const mailboxes = useQuery({ ...mailboxesQuery, enabled });
  const features = useQuery({ ...workspaceFeaturesQuery, enabled });
  return (
    enabled &&
    features.data !== undefined &&
    providers.data?.connectable.includes(CONNECTABLE) === true &&
    workspaces.data?.length === 0 &&
    mailboxes.data?.length === 0
  );
}
