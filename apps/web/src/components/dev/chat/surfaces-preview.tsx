import { type ReactNode, useState } from "react";
import { SurfacesBackendContext } from "@/chat/surfaces/surfaces-backend";
import { resetSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import { fixtureSurfacesBackend } from "@/components/dev/chat/backends/chat-surfaces-backend";
import {
  type SurfaceScene,
  surfaceSceneUi,
} from "@/components/dev/chat/scenes/chat-surface-scenes";

export function SurfacesPreview({
  brokenImages = false,
  children,
  scene,
}: {
  readonly brokenImages?: boolean;
  readonly children: ReactNode;
  readonly scene: SurfaceScene | null;
}) {
  const [backend] = useState(() => {
    resetSurfacesUi(surfaceSceneUi(scene));
    return fixtureSurfacesBackend({
      brokenImages,
      listsOff: scene === "lists-off",
    });
  });
  return (
    <SurfacesBackendContext value={backend}>{children}</SurfacesBackendContext>
  );
}
