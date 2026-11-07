import { ExternalId } from "@avazal/schema/chat/ids";
import type { CanvasDocument } from "@avazal/schema/chat/surfaces";

export const PLACEHOLDER_CANVAS: CanvasDocument = {
  fileId: ExternalId.make("placeholder"),
  title: "Placeholder canvas title",
  html: "<p>A placeholder paragraph about as long as the first paragraph of a canvas usually is, wrapping onto a second line.</p><h2>Placeholder heading</h2><p>Another placeholder line.</p>",
  editedBy: null,
  editedAt: null,
  link: null,
};
