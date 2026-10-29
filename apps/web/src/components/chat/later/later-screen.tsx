import type { LaterKey, LaterState } from "@avazal/schema/chat-saved";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { List } from "@avazal/ui/components/list";
import {
  ArchiveIcon,
  BookmarkSimpleIcon,
  CheckCircleIcon,
  ClockIcon,
  type Icon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { membersById } from "@/chat/chat-directory";
import { queryFailure } from "@/chat/query-failure";
import { useSavedBackend } from "@/chat/saved-backend";
import { PLACEHOLDER_LATER } from "@/chat/saved-placeholders";
import { laterQuery } from "@/chat/saved-queries";
import { useSavedScene } from "@/chat/saved-scene";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useLater } from "@/chat/use-later";
import { useChatDirectory } from "@/components/chat/chat-context";
import { InfoIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabs } from "@/components/chat/home/home-tabs";
import { LaterRow } from "@/components/chat/later/later-row";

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
          <HeaderBar
            className="no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden"
            size="sm"
          >
            <HomeTabs label="Later">
              {TABS.map((tab) => (
                <HomeTab
                  active={tab.state === state}
                  count={countOf(tab)}
                  icon={TAB_ICONS[tab.state]}
                  key={tab.state}
                  to={{ kind: "later", state: tab.state }}
                >
                  {tab.label}
                </HomeTab>
              ))}
            </HomeTabs>
            <span className="shrink-0 text-2xs text-ink-subtle leading-3.5">
              Only in Avazal
            </span>
          </HeaderBar>
        }
        title="Later"
      />
      <HomeBody
        empty={
          <EmptyState variant="list">
            <EmptyState.Content>
              <EmptyState.Title>{EMPTY[state].title}</EmptyState.Title>
              <EmptyState.Description>
                {EMPTY[state].description}
              </EmptyState.Description>
            </EmptyState.Content>
          </EmptyState>
        }
        failure={queryFailure(query)}
        footer={
          <List.Footnote>
            <InfoIcon />
            <List.FootnoteText>
              Saved items and reminders live in Avazal. Things you saved or set
              reminders on elsewhere won't show up here.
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
