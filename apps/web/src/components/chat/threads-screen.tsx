import type { ThreadsPage } from "@avazal/schema/chat-api";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { SmallCheckIcon } from "@/components/chat/chat-icons";
import { HeaderActions } from "@/components/chat/header-actions";
import { HeaderNote } from "@/components/chat/header-bar";
import { HomeHeader, HomeTitle } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ThreadCard } from "@/components/chat/thread-card";

export function ThreadsScreen({
  loading,
  page,
}: {
  readonly loading: boolean;
  readonly page: ThreadsPage;
}) {
  const conversations = new Map(
    page.conversations.map(
      (conversation) => [conversation.id, conversation] as const
    )
  );
  return (
    <HomeScreen>
      <HomeHeader>
        <HomeTitle>Threads</HomeTitle>
        <HeaderNote>Threads you follow</HeaderNote>
        <HeaderActions label="Threads options" />
      </HomeHeader>
      <SkeletonScope loading={loading}>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-4 [scrollbar-gutter:stable]">
          {page.threads.map((thread) => (
            <ThreadCard
              conversation={
                conversations.get(thread.root.conversationId) ?? null
              }
              key={`${thread.root.conversationId}:${thread.root.id}`}
              thread={thread}
            />
          ))}
          <div className="flex flex-col items-center gap-1 pt-7">
            <SmallCheckIcon className="size-4 text-ink-faint" />
            <p className="font-medium text-ink-muted text-label">
              {page.threads.length === 0
                ? "No threads yet"
                : "You've seen every thread you follow"}
            </p>
            <p className="text-ink-subtle text-xs">
              Threads you followed elsewhere show up here after their next
              reply.
            </p>
            <p className="pt-1 text-2xs text-ink-subtle leading-3.5">
              Following and unfollowing · Only in Avazal
            </p>
          </div>
        </div>
      </SkeletonScope>
    </HomeScreen>
  );
}
