import { EmptyState } from "@avazal/ui/components/empty-state";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { List } from "@avazal/ui/components/list";
import {
  ClockIcon,
  PaperPlaneTiltIcon,
  PencilSimpleIcon,
} from "@phosphor-icons/react";
import type { DraftsTab } from "@/chat/chat-view";
import {
  PLACEHOLDER_DRAFTS,
  PLACEHOLDER_SCHEDULED,
  PLACEHOLDER_SENT,
} from "@/chat/saved-placeholders";
import { useSavedLists } from "@/chat/use-saved-lists";
import { useChatDirectory } from "@/components/chat/chat-context";
import { InfoIcon, PendingIcon } from "@/components/chat/chat-icons";
import { DraftsList } from "@/components/chat/drafts/drafts-list";
import { ScheduledList } from "@/components/chat/drafts/scheduled-list";
import { SentList } from "@/components/chat/drafts/sent-list";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabs } from "@/components/chat/home/home-tabs";
import { LinkOutLabel } from "@/components/chat/link-out-label";

export function DraftsSentScreen({ tab }: { readonly tab: DraftsTab }) {
  const { capabilities, workspaceId } = useChatDirectory();
  const scheduleSend = capabilities?.scheduleSend !== false;
  const lists = useSavedLists(workspaceId, scheduleSend);
  const shown = tab === "scheduled" && !scheduleSend ? "drafts" : tab;
  return (
    <HomeScreen>
      <HomeHeader
        icon={PaperPlaneTiltIcon}
        tabs={
          <HeaderBar
            className="no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden"
            size="sm"
          >
            <HomeTabs label="Drafts and sent">
              <HomeTab
                active={tab === "drafts"}
                count={lists.drafts?.length ?? null}
                icon={PencilSimpleIcon}
                to={{ kind: "drafts", tab: "drafts" }}
              >
                Drafts
              </HomeTab>
              {scheduleSend ? (
                <HomeTab
                  active={tab === "scheduled"}
                  count={lists.scheduled?.length ?? null}
                  icon={ClockIcon}
                  to={{ kind: "drafts", tab: "scheduled" }}
                >
                  Scheduled
                </HomeTab>
              ) : null}
              <HomeTab
                active={tab === "sent"}
                icon={PaperPlaneTiltIcon}
                to={{ kind: "drafts", tab: "sent" }}
              >
                Sent
              </HomeTab>
            </HomeTabs>
          </HeaderBar>
        }
        title="Drafts & sent"
      />
      {shown === "drafts" ? (
        <HomeBody
          empty={
            <EmptyState variant="list">
              <EmptyState.Content>
                <EmptyState.Title>No drafts</EmptyState.Title>
                <EmptyState.Description>
                  Start typing in any conversation and Avazal keeps the draft
                  here.
                </EmptyState.Description>
              </EmptyState.Content>
            </EmptyState>
          }
          failure={lists.failures[shown]}
          footer={
            <List.Footnote>
              <InfoIcon />
              <List.FootnoteText>
                Drafts are saved to your Avazal account. Drafts started outside
                Avazal don't appear here.
              </List.FootnoteText>
              <span className="text-2xs text-ink-subtle leading-3.5">
                Only in Avazal
              </span>
            </List.Footnote>
          }
          isEmpty={lists.drafts?.length === 0}
          loading={lists.drafts === null}
        >
          <DraftsList
            drafts={lists.drafts ?? PLACEHOLDER_DRAFTS}
            onDelete={lists.removeDraft}
          />
        </HomeBody>
      ) : null}
      {shown === "scheduled" ? (
        <HomeBody
          empty={
            <EmptyState variant="list">
              <EmptyState.Icon>
                <PendingIcon />
              </EmptyState.Icon>
              <EmptyState.Content>
                <EmptyState.Title>Nothing scheduled</EmptyState.Title>
                <EmptyState.Description>
                  Messages you schedule in Avazal wait here until they send.
                </EmptyState.Description>
              </EmptyState.Content>
            </EmptyState>
          }
          failure={lists.failures[shown]}
          footer={
            <List.Footnote>
              <InfoIcon />
              <List.FootnoteText>
                Messages scheduled outside Avazal keep their schedule but don't
                show up here.
              </List.FootnoteText>
              <LinkOutLabel
                className="font-medium text-ink-muted text-xs"
                to="workspace"
              />
            </List.Footnote>
          }
          isEmpty={lists.scheduled?.length === 0}
          loading={lists.scheduled === null}
        >
          <ScheduledList
            busy={lists.busy}
            onCancel={lists.cancel}
            onEdit={lists.edit}
            onSendNow={lists.sendNow}
            scheduled={lists.scheduled ?? PLACEHOLDER_SCHEDULED}
          />
        </HomeBody>
      ) : null}
      {shown === "sent" ? (
        <HomeBody
          empty={
            <EmptyState variant="list">
              <EmptyState.Content>
                <EmptyState.Title>Nothing sent yet</EmptyState.Title>
                <EmptyState.Description>
                  Messages you send show up here, newest first.
                </EmptyState.Description>
              </EmptyState.Content>
            </EmptyState>
          }
          failure={lists.failures[shown]}
          isEmpty={lists.sent?.messages.length === 0}
          loading={lists.sent === null}
        >
          <SentList page={lists.sent ?? PLACEHOLDER_SENT} />
        </HomeBody>
      ) : null}
    </HomeScreen>
  );
}
