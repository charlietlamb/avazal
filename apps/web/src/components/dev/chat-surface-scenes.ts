import { ExternalId } from "@avazal/schema/chat-ids";
import { INITIAL_SURFACES_UI, type SurfacesUi } from "@/chat/surfaces-ui";

const SURFACE_SCENES = [
  "preview",
  "grid",
  "empty",
  "edit-cell",
  "add-bookmark",
  "lists-off",
] as const;
export type SurfaceScene = (typeof SURFACE_SCENES)[number];

export const isSurfaceScene = (value: unknown): value is SurfaceScene =>
  SURFACE_SCENES.some((scene) => scene === value);

const SCENE_UI: Readonly<Record<SurfaceScene, Partial<SurfacesUi>>> = {
  preview: { selectedFile: ExternalId.make("F0INVOICE") },
  grid: { layout: "grid" },
  empty: { filter: "snippets" },
  "edit-cell": {
    editingCell: { itemId: ExternalId.make("Rec4"), columnId: "due" },
  },
  "add-bookmark": { bookmarkDialog: { kind: "add" } },
  "lists-off": {},
};

export const surfaceSceneUi = (scene: SurfaceScene | null): SurfacesUi => ({
  ...INITIAL_SURFACES_UI,
  ...(scene === null ? {} : SCENE_UI[scene]),
});
