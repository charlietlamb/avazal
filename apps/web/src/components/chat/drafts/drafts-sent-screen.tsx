import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { DraftsTab } from "@/chat/chat-view";
import {
  PLACEHOLDER_DRAFTS,
  PLACEHOLDER_SENT,
} from "@/chat/saved-placeholders";
import { useSavedLists } from "@/chat/use-saved-lists";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DraftsList } from "@/components/chat/drafts/drafts-list";
import { ScheduledList } from "@/components/chat/drafts/scheduled-list";
import { SentList } from "@/components/chat/drafts/sent-list";
import { HeaderMoreButton } from "@/components/chat/header-more-button";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { HomeTabsHeader } from "@/components/chat/home/home-tabs-header";

export function DraftsSentScreen({ tab }: { readonly tab: DraftsTab }) {
  const { capabilities, workspaceId } = useChatDirectory();
  const scheduleSend = capabilities?.scheduleSend === true;
  const lists = useSavedLists(workspaceId, scheduleSend);
  const tabs = [
    {
      active: tab === "drafts",
      count: lists.drafts?.length ?? null,
      label: "Drafts",
      to: { kind: "drafts", tab: "drafts" },
    },
    ...(scheduleSend
      ? [
          {
            active: tab === "scheduled",
            count: lists.scheduled?.length ?? null,
            label: "Scheduled",
            to: { kind: "drafts", tab: "scheduled" },
          } as const,
        ]
      : []),
    {
      active: tab === "sent",
      label: "Sent",
      to: { kind: "drafts", tab: "sent" },
    },
  ] as const;
  const shown = tab === "scheduled" && !scheduleSend ? "drafts" : tab;
  return (
    <HomeScreen>
      <HomeTabsHeader label="Drafts and sent" tabs={tabs}>
        <HeaderMoreButton label="Drafts and sent options" />
      </HomeTabsHeader>
      <HomeBody>
        {shown === "drafts" ? (
          <SkeletonScope loading={lists.drafts === null}>
            <DraftsList
              drafts={lists.drafts ?? PLACEHOLDER_DRAFTS}
              onDelete={lists.removeDraft}
            />
          </SkeletonScope>
        ) : null}
        {shown === "scheduled" ? (
          <ScheduledList
            busy={lists.busy}
            onCancel={lists.cancel}
            onEdit={lists.edit}
            onSendNow={lists.sendNow}
            scheduled={lists.scheduled ?? []}
          />
        ) : null}
        {shown === "sent" ? (
          <SkeletonScope loading={lists.sent === null}>
            <SentList page={lists.sent ?? PLACEHOLDER_SENT} />
          </SkeletonScope>
        ) : null}
      </HomeBody>
    </HomeScreen>
  );
}
