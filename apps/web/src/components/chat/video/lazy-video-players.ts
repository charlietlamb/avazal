import { lazy } from "react";

const loadInline = () => import("@/components/chat/video/inline-video-player");
const loadStage = () => import("@/components/chat/video/stage-video-player");
const loadComposer = () =>
  import("@/components/chat/composer/composer-video-player");

export const InlineVideoPlayer = lazy(loadInline);

export const StageVideoPlayer = lazy(loadStage);

export const ComposerVideoPlayer = lazy(loadComposer);

export const warmVideoPlayer = () => {
  loadInline().catch(() => undefined);
};
