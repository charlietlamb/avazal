import { type ReactNode, useState } from "react";
import { SurfacesBackendContext } from "@/chat/surfaces-backend";
import { resetSurfacesUi } from "@/chat/surfaces-ui";
import {
  type SurfaceScene,
  surfaceSceneUi,
} from "@/components/dev/chat-surface-scenes";
import { fixtureSurfacesBackend } from "@/components/dev/chat-surfaces-backend";

export function SurfacesPreview({
  children,
  scene,
}: {
  readonly children: ReactNode;
  readonly scene: SurfaceScene | null;
}) {
  const [backend] = useState(() => {
    resetSurfacesUi(surfaceSceneUi(scene));
    return fixtureSurfacesBackend({ listsOff: scene === "lists-off" });
  });
  return (
    <SurfacesBackendContext value={backend}>{children}</SurfacesBackendContext>
  );
}
