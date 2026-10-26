import type { HuddlesPage } from "@avazal/schema/chat-surfaces";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { huddlesQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ListNote } from "@/components/chat/drafts/list-note";
import {
  HeaderBar,
  HeaderNote,
  WORKSPACE_SOURCE,
} from "@/components/chat/header-bar";
import { LiveHuddleCard } from "@/components/chat/huddles/live-huddle-card";
import { RecentHuddleRow } from "@/components/chat/huddles/recent-huddle-row";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { SurfaceOff } from "@/components/chat/surfaces/surface-off";
import { WithMembers } from "@/components/chat/surfaces/with-members";

const EMPTY: HuddlesPage = { live: [], recent: [], members: [] };

function Group({
  children,
  className,
  title,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly title: string;
}) {
  return (
    <div className={cn("flex flex-col", className)}>
      <h3 className="flex h-7.5 shrink-0 items-center px-4.5 font-medium text-ink-subtle text-xs">
        {title}
      </h3>
      {children}
    </div>
  );
}

function HuddleList({ page }: { readonly page: HuddlesPage }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 py-2 [scrollbar-gutter:stable]">
      {page.live.length === 0 ? null : (
        <Group title="Live now">
          <div className="flex flex-col gap-2">
            {page.live.map((entry) => (
              <LiveHuddleCard entry={entry} key={entry.messageId} />
            ))}
          </div>
        </Group>
      )}
      <Group className={cn(page.live.length > 0 && "pt-4")} title="Recent">
        {page.recent.length === 0 ? (
          <p className="px-4.5 text-ink-faint text-xs">
            Huddles from your channels and DMs will show up here.
          </p>
        ) : (
          page.recent.map((entry) => (
            <RecentHuddleRow entry={entry} key={entry.messageId} />
          ))
        )}
      </Group>
      <ListNote
        className="pt-2"
        trailing={
          <LinkOutLabel
            className="font-medium text-ink-muted text-xs"
            to="workspace"
          />
        }
      >
        Huddle notes open read-only. Starting a huddle happens in the desktop
        app.
      </ListNote>
    </div>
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
      <SurfaceOff
        link={null}
        reason={
          rejectionReason(huddles.error) ??
          "This workspace doesn't share huddles with Avazal."
        }
        title="Huddles aren't available here"
        to={"workspace"}
      />
    );
  }
  return (
    <WithMembers members={huddles.data?.members ?? []}>
      <SkeletonScope loading={huddles.data === undefined}>
        <HuddleList page={huddles.data ?? EMPTY} />
      </SkeletonScope>
    </WithMembers>
  );
}

export function HuddlesScreen() {
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <HeaderBar source={WORKSPACE_SOURCE}>
        <span className="shrink-0 font-medium text-ink text-xs">Huddles</span>
        <HeaderNote>
          Live and recent huddles in your channels and DMs
        </HeaderNote>
      </HeaderBar>
      <HuddlesBody />
    </section>
  );
}
