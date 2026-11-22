import { Kbd } from "@avazal/ui/components/kbd";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { conversationTitle } from "@/chat/directory/chat-directory";
import type { SurfaceKind } from "@/chat/surfaces/surface-command";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { TAB_ICONS } from "@/components/chat/tabs/tab-icons";

const COPY: Readonly<Record<SurfaceKind, { name: string; hint: string }>> = {
  canvas: { name: "Canvas", hint: "Opens as a tab and posts it here" },
  list: { name: "List", hint: "Pick its fields, then it opens as a tab" },
};

export function SurfaceCreateMenu() {
  const { actions, meta, state } = useComposer();
  const conversation = useConversationComposer();
  const { surface, surfaceOptions } = conversation.state;
  const { members } = useChatDirectory();
  if (surface === null || state.autocomplete !== null) {
    return null;
  }
  return (
    <SuggestionMenu.Positioner anchor={meta.editor.ref} className="w-90">
      <SuggestionMenu.Label>
        Create in #{conversationTitle(meta.conversation, members)}
      </SuggestionMenu.Label>
      <SuggestionMenu.List aria-label="Create">
        {surfaceOptions.map(({ kind, limit }) => {
          const Icon = TAB_ICONS[kind];
          const highlighted = kind === surface.kind;
          return (
            <SuggestionMenu.Item
              aria-disabled={limit !== null}
              className="h-10"
              data-disabled={limit === null ? undefined : ""}
              highlighted={highlighted}
              key={kind}
              onChoose={() => {
                conversation.actions.chooseSurface(kind);
                actions.submit();
              }}
              onHighlight={() => conversation.actions.chooseSurface(kind)}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-item bg-chip">
                <Icon aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium text-ink">
                  {COPY[kind].name} “{surface.title}”
                </span>
                <span className="truncate text-ink-subtle text-xs leading-4">
                  {limit ?? COPY[kind].hint}
                </span>
              </span>
              {highlighted && limit === null ? (
                <Kbd aria-hidden="true">↵</Kbd>
              ) : null}
            </SuggestionMenu.Item>
          );
        })}
      </SuggestionMenu.List>
    </SuggestionMenu.Positioner>
  );
}
