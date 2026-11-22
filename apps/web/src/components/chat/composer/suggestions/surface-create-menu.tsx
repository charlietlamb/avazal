import { Kbd } from "@avazal/ui/components/kbd";
import { SuggestionMenu } from "@avazal/ui/components/suggestion-menu/suggestion-menu";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { TAB_ICONS } from "@/components/chat/tabs/tab-icons";

const NOOP = () => undefined;

export function SurfaceCreateMenu() {
  const { actions, meta, state } = useComposer();
  const { surface } = useConversationComposer().state;
  const { members } = useChatDirectory();
  if (surface === null || state.autocomplete !== null) {
    return null;
  }
  const Icon = TAB_ICONS.canvas;
  return (
    <SuggestionMenu.Positioner anchor={meta.editor.ref} className="w-90">
      <SuggestionMenu.Label>
        Create in #{conversationTitle(meta.conversation, members)}
      </SuggestionMenu.Label>
      <SuggestionMenu.List aria-label="Create">
        <SuggestionMenu.Item
          className="h-10"
          highlighted
          onChoose={actions.submit}
          onHighlight={NOOP}
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-item bg-chip">
            <Icon aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium text-ink">
              Canvas “{surface.title}”
            </span>
            <span className="truncate text-ink-subtle text-xs leading-4">
              Opens as a tab and posts it here
            </span>
          </span>
          <Kbd aria-hidden="true">↵</Kbd>
        </SuggestionMenu.Item>
      </SuggestionMenu.List>
    </SuggestionMenu.Positioner>
  );
}
