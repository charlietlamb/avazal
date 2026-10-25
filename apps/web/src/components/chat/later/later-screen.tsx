import type { LaterKey, LaterState } from "@avazal/schema/chat-saved";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { membersById } from "@/chat/chat-directory";
import { useSavedBackend } from "@/chat/saved-backend";
import { PLACEHOLDER_LATER } from "@/chat/saved-placeholders";
import { laterQuery } from "@/chat/saved-queries";
import { useSavedScene } from "@/chat/saved-scene";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useLater } from "@/chat/use-later";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ListEmpty } from "@/components/chat/drafts/list-empty";
import { ListNote } from "@/components/chat/drafts/list-note";
import { LaterRow } from "@/components/chat/later/later-row";
import { UnderlineTabs } from "@/components/chat/underline-tabs";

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
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <UnderlineTabs
        label="Later"
        tabs={TABS.map((tab) => ({
          active: tab.state === state,
          count: tab.counted && !loading ? page.counts[tab.state] : null,
          label: tab.label,
          to: { kind: "later", state: tab.state },
        }))}
        trailing={
          <span className="self-center text-2xs text-ink-subtle">
            Only in Avazal
          </span>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 py-2 [scrollbar-gutter:stable]">
        <SkeletonScope loading={loading}>
          {items.length === 0 && !loading ? (
            <ListEmpty {...EMPTY[state]} />
          ) : (
            items.map((item, index) => (
              <LaterRow
                item={item}
                key={`${item.conversationId}:${item.messageId}`}
                members={members}
                onChange={(patch) => later.set(keyOf(item), patch)}
                onRemove={() => later.remove(keyOf(item))}
                reminderMenu={scene.reminderMenu && index === 0}
                reminderTime={preferences.reminderTime}
              />
            ))
          )}
        </SkeletonScope>
        <div className="pt-2">
          <ListNote>
            Saved items and reminders live in Avazal. Things you saved or set
            reminders on elsewhere won't show up here.
          </ListNote>
        </div>
      </div>
    </section>
  );
}
