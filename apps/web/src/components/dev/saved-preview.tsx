import { type ReactNode, useState } from "react";
import { SavedBackendContext } from "@/chat/saved-backend";
import { SavedSceneContext } from "@/chat/saved-scene";
import type { ChatFixtureState } from "@/components/dev/chat-fixtures";
import type { ChatMessageScene } from "@/components/dev/chat-message-scenes";
import { createFixtureSavedBackend } from "@/components/dev/chat-saved-backend";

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
