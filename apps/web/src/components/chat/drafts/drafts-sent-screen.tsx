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
import { UnderlineTabs } from "@/components/chat/underline-tabs";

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
      count: null,
      label: "Sent",
      to: { kind: "drafts", tab: "sent" },
    },
  ] as const;
  const shown = tab === "scheduled" && !scheduleSend ? "drafts" : tab;
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <UnderlineTabs label="Drafts and sent" tabs={tabs} />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pb-4 [scrollbar-gutter:stable]">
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
      </div>
    </section>
  );
}
