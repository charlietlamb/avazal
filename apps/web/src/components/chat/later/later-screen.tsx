import type { LaterKey, LaterState } from "@avazal/schema/chat/messages/saved";
import { List } from "@avazal/ui/components/list/list";
import {
  ArchiveIcon,
  BookmarkSimpleIcon,
  CheckCircleIcon,
  ClockIcon,
  type Icon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import { queryFailure } from "@/chat/data/query-failure";
import { membersById } from "@/chat/directory/chat-directory";
import { useLater } from "@/chat/later/use-later";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { PLACEHOLDER_LATER } from "@/chat/saved/saved-placeholders";
import { laterQuery } from "@/chat/saved/saved-queries";
import { useSavedScene } from "@/chat/saved/saved-scene";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { InfoIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ChatLink } from "@/components/chat/chat-link";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { LaterRow } from "@/components/chat/later/later-row";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const TAB_ICONS: Record<LaterState, Icon> = {
  in_progress: ClockIcon,
  archived: ArchiveIcon,
  completed: CheckCircleIcon,
};

const keyOf = (item: LaterKey): LaterKey => ({
  conversationId: item.conversationId,
  messageId: item.messageId,
});

const TABS: readonly {
  readonly counted: boolean;
  readonly label: string;
  readonly state: LaterState;
}[] = [
  { state: "in_progress", label: "In progress", counted: true },
  { state: "archived", label: "Archived", counted: false },
  { state: "completed", label: "Completed", counted: true },
];

const EMPTY: Readonly<
  Record<LaterState, { readonly description: string; readonly title: string }>
> = {
  in_progress: {
    title: "Nothing saved for later",
    description: "Save a message from its menu and it waits here.",
  },
  archived: {
    title: "Nothing archived",
    description: "Archive an item to keep it without the reminder.",
  },
  completed: {
    title: "Nothing completed yet",
    description: "Tick an item when you're done with it.",
  },
};

export function LaterScreen({ state }: { readonly state: LaterState }) {
  const { members: directory, workspaceId } = useChatDirectory();
  const backend = useSavedBackend();
  const scene = useSavedScene();
  const { preferences } = useChatPreferences();
  const later = useLater(workspaceId);
  const syncsWithSlack = useSlackSession() !== null;
  const query = useQuery(laterQuery(workspaceId, state, backend));
  const page = query.data ?? PLACEHOLDER_LATER;
  const loading = query.data === undefined;
  const members = membersById([...directory.values()], page.members);
  const items = loading
    ? page.items
    : page.items.filter((item) => item.state === state);
  const countOf = (tab: (typeof TABS)[number]) => {
    if (!tab.counted) {
      return;
    }
    return loading ? null : page.counts[tab.state];
  };
  return (
    <HomeScreen>
      <HomeHeader
        icon={BookmarkSimpleIcon}
        tabs={
          <HomeTabBar
            aside={
              <span className="shrink-0 text-2xs text-ink-subtle leading-3.5">
                {syncsWithSlack ? "Syncs with Slack" : "Only in Avazal"}
              </span>
            }
            label="Later"
          >
            {TABS.map((tab) => (
              <HomeTab
                active={tab.state === state}
                count={countOf(tab)}
                icon={TAB_ICONS[tab.state]}
                key={tab.state}
                link={<ChatLink to={{ kind: "later", state: tab.state }} />}
              >
                {tab.label}
              </HomeTab>
            ))}
          </HomeTabBar>
        }
        title="Later"
      />
      <HomeBody
        empty={
          <ListEmpty
            description={EMPTY[state].description}
            glyph={TAB_ICONS[state]}
            title={EMPTY[state].title}
          />
        }
        failure={queryFailure(query)}
        footer={
          <List.Footnote>
            <InfoIcon />
            <List.FootnoteText>
              {syncsWithSlack
                ? "Saved items and reminders sync with Slack while the desktop app is signed in."
                : "Saved items and reminders live in Avazal. Things you saved or set reminders on elsewhere won't show up here."}
            </List.FootnoteText>
          </List.Footnote>
        }
        isEmpty={items.length === 0}
        loading={loading}
      >
        <List density="comfortable">
          {items.map((item, index) => (
            <LaterRow
              item={item}
              key={`${item.conversationId}:${item.messageId}`}
              members={members}
              onChange={(patch) => later.set(keyOf(item), patch)}
              onRemove={() => later.remove(keyOf(item))}
              reminderMenu={scene.reminderMenu && index === 0}
              reminderTime={preferences.reminderTime}
            />
          ))}
        </List>
      </HomeBody>
    </HomeScreen>
  );
}
