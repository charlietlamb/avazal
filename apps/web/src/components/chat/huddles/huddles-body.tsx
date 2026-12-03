import type { HuddlesPage } from "@avazal/schema/chat/surfaces";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { HeadphonesIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surfaces/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { huddlesQuery } from "@/chat/surfaces/surfaces-queries";
import { InfoIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HuddleList } from "@/components/chat/huddles/huddle-list";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { WithMembers } from "@/components/chat/surfaces/with-members";

export function HuddlesBody() {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const enabled = capabilities?.huddles === true;
  const huddles = useQuery({
    ...huddlesQuery(backend, workspaceId),
    enabled,
  });
  if (!enabled || (huddles.isError && huddles.data === undefined)) {
    return (
      <EmptyState variant="surface">
        <EmptyState.Art tone="missing">
          <HeadphonesIcon weight="bold" />
        </EmptyState.Art>
        <EmptyState.Title>Huddles aren't available here</EmptyState.Title>
        {rejectionReason(huddles.error) === null ? null : (
          <EmptyState.Description>
            {rejectionReason(huddles.error)}
          </EmptyState.Description>
        )}
        <EmptyState.Actions>
          <SurfaceLinkOut to={"workspace"} />
        </EmptyState.Actions>
      </EmptyState>
    );
  }
  return (
    <WithMembers members={huddles.data?.members ?? []}>
      <HomeBody
        footer={
          <List.Footnote>
            <InfoIcon />
            <List.FootnoteText>
              Huddle notes open read-only. Starting a huddle happens in the
              desktop app.
            </List.FootnoteText>
            <LinkOutLabel
              className="font-medium text-ink-muted text-xs"
              to="workspace"
            />
          </List.Footnote>
        }
        loading={huddles.data === undefined}
      >
        <HuddleList page={huddles.data ?? EMPTY} />
      </HomeBody>
    </WithMembers>
  );
}

const EMPTY: HuddlesPage = { live: [], recent: [], members: [] };
