import type { ExternalId } from "@avazal/schema/chat/ids";
import { Link } from "@tanstack/react-router";
import {
  CHAT_FIXTURE_STATES,
  type ChatFixtureState,
} from "@/components/dev/chat/fixtures/chat-fixtures";
import {
  COMPOSER_SCENES,
  type ComposerScene,
} from "@/components/dev/chat/scenes/chat-composer-scenes";
import { showDevToasts } from "@/components/dev/dev-toasts";
import { PREVIEW_STATE_OPTION } from "@/components/dev/preview-state-nav";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function ChatPreviewToolbar({
  composer = null,
  state,
  threadRoot = null,
}: {
  readonly composer?: ComposerScene | null;
  readonly state: ChatFixtureState;
  readonly threadRoot?: ExternalId | null;
}) {
  return (
    <nav
      aria-label="Preview states"
      className="fixed top-12 right-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-lg bg-raised p-1 shadow-menu"
    >
      <div className="flex items-center gap-1 overflow-x-auto">
        {CHAT_FIXTURE_STATES.map((option) => (
          <Link
            aria-current={option === state ? "page" : undefined}
            className={PREVIEW_STATE_OPTION}
            from="/dev/chat"
            key={option}
            search={(prev) => ({ ...prev, state: option })}
            to="/dev/chat"
          >
            {option}
          </Link>
        ))}
        <button
          className={PREVIEW_STATE_OPTION}
          onClick={showDevToasts}
          type="button"
        >
          toasts
        </button>
        <ThemeToggle />
      </div>
      <div className="flex max-w-180 flex-wrap items-center gap-1">
        {COMPOSER_SCENES.map((option) => (
          <Link
            aria-current={option === composer ? "page" : undefined}
            className={PREVIEW_STATE_OPTION}
            from="/dev/chat"
            key={option}
            search={(prev) => ({
              ...prev,
              composer: option,
              ...((option === "thread" || option === "thread-attachments") &&
              threadRoot !== null
                ? { thread: threadRoot }
                : {}),
            })}
            to="/dev/chat"
          >
            {option}
          </Link>
        ))}
      </div>
    </nav>
  );
}
