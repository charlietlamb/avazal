import type { HuddlesPage } from "@avazal/schema/chat-surfaces";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { List } from "@avazal/ui/components/list";
import { HeadphonesIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { huddlesQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { InfoIcon } from "@/components/chat/chat-icons";
import { HeaderActions } from "@/components/chat/header-actions";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { LiveHuddleRow } from "@/components/chat/huddles/live-huddle-row";
import { RecentHuddleRow } from "@/components/chat/huddles/recent-huddle-row";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { HuddleIcon } from "@/components/chat/surfaces/surface-icons";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { WithMembers } from "@/components/chat/surfaces/with-members";

const EMPTY: HuddlesPage = { live: [], recent: [], members: [] };

function HuddleList({ page }: { readonly page: HuddlesPage }) {
  return (
    <List>
      {page.live.length === 0 ? null : (
        <List.Group label="Live now">
          {page.live.map((entry) => (
            <LiveHuddleRow entry={entry} key={entry.messageId} />
          ))}
        </List.Group>
      )}
      <List.Group label="Recent">
        {page.recent.length === 0 ? (
          <li className="flex h-9 items-center px-3 text-ink-faint text-xs leading-4">
            Huddles from your channels and DMs will show up here.
          </li>
        ) : (
          page.recent.map((entry) => (
            <RecentHuddleRow entry={entry} key={entry.messageId} />
          ))
        )}
      </List.Group>
    </List>
  );
}

function HuddlesBody() {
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
        <EmptyState.Icon>
          <HuddleIcon />
        </EmptyState.Icon>
        <EmptyState.Title>Huddles aren't available here</EmptyState.Title>
        <EmptyState.Description>
          {rejectionReason(huddles.error) ??
            "This workspace doesn't share huddles with Avazal."}
        </EmptyState.Description>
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

export function HuddlesScreen() {
  return (
    <HomeScreen>
      <HomeHeader icon={HeadphonesIcon} title="Huddles">
        <HeaderBar.Note>
          Live and recent huddles in your channels and DMs
        </HeaderBar.Note>
        <HeaderActions label="Huddles options" more={false} />
      </HomeHeader>
      <HuddlesBody />
    </HomeScreen>
  );
}
