import { List } from "@avazal/ui/components/list/list";
import {
  ClockIcon,
  PaperPlaneTiltIcon,
  PencilSimpleIcon,
} from "@phosphor-icons/react";
import {
  PLACEHOLDER_DRAFTS,
  PLACEHOLDER_SCHEDULED,
  PLACEHOLDER_SENT,
} from "@/chat/saved/saved-placeholders";
import { useSavedLists } from "@/chat/saved/use-saved-lists";
import type { DraftsTab } from "@/chat/view/chat-view";
import { InfoIcon } from "@/components/chat/chat-icons";
import { DraftsList } from "@/components/chat/drafts/drafts-list";
import { ScheduledList } from "@/components/chat/drafts/scheduled-list";
import { SentList } from "@/components/chat/drafts/sent-list";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ChatLink } from "@/components/chat/chat-link";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
          <HomeTabBar label="Drafts and sent">
            <HomeTab
              active={tab === "drafts"}
              count={lists.drafts?.length ?? null}
              icon={PencilSimpleIcon}
              link={<ChatLink to={{ kind: "drafts", tab: "drafts" }} />}
            >
              Drafts
            </HomeTab>
            {scheduleSend ? (
              <HomeTab
                active={tab === "scheduled"}
                count={lists.scheduled?.length ?? null}
                icon={ClockIcon}
                link={<ChatLink to={{ kind: "drafts", tab: "scheduled" }} />}
              >
                Scheduled
              </HomeTab>
            ) : null}
            <HomeTab
              active={tab === "sent"}
              icon={PaperPlaneTiltIcon}
              link={<ChatLink to={{ kind: "drafts", tab: "sent" }} />}
            >
              Sent
            </HomeTab>
          </HomeTabBar>
        }
        title="Drafts & sent"
      />
      {shown === "drafts" ? (
        <HomeBody
          empty={
            <ListEmpty
              description="Start typing in any conversation and Avazal keeps the draft here."
              glyph={PencilSimpleIcon}
              title="No drafts"
            />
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
            <ListEmpty
              description="Messages you schedule in Avazal wait here until they send."
              glyph={ClockIcon}
              title="Nothing scheduled"
            />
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
            <ListEmpty
              description="Messages you send show up here, newest first."
              glyph={PaperPlaneTiltIcon}
              title="Nothing sent yet"
            />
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
