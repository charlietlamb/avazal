import { type ReactNode, useState } from "react";
import { SavedBackendContext } from "@/chat/saved/saved-backend";
import { SavedSceneContext } from "@/chat/saved/saved-scene";
import { createFixtureSavedBackend } from "@/components/dev/chat/backends/chat-saved-backend";
import type { ChatFixtureState } from "@/components/dev/chat/fixtures/chat-fixtures";
import type { ChatMessageScene } from "@/components/dev/chat/scenes/chat-message-scenes";

export function SavedPreview({
  children,
  scene,
  state,
}: {
  readonly children: ReactNode;
  readonly scene: ChatMessageScene | null;
  readonly state: ChatFixtureState;
}) {
  const [backend] = useState(() =>
    createFixtureSavedBackend({
      drafts: state !== "empty",
      later: state !== "empty",
    })
  );
  return (
    <SavedBackendContext value={backend}>
      <SavedSceneContext value={{ reminderMenu: scene === "reminder" }}>
        {children}
      </SavedSceneContext>
    </SavedBackendContext>
  );
}
