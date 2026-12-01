import { toExternalId } from "@avazal/schema/chat/ids";
import type {
  SharedDoc,
  SharedObject,
  SharedTarget,
} from "@avazal/schema/shared/api";
import { Option } from "effect";
import type { CanvasSnapshot } from "../../repositories/canvas-snapshots";
import type { SharedPlace } from "../../repositories/shared-places";
import { docBlocks } from "./canvas-doc";
import { sharerSlackUrlOf } from "./shared-access";
import type { SharedVisit } from "./shared-standing";

export type ListTarget = Exclude<SharedTarget, { readonly _tag: "Canvas" }>;

export type Frame = ReturnType<typeof frameOf>;

const optionalField = <A, K extends string>(
  value: Option.Option<A>,
  key: K
): { readonly [P in K]?: A } =>
  Option.match(value, {
    onNone: () => ({}),
    onSome: (found) => ({ [key]: found }) as { readonly [P in K]: A },
  });

export const frameOf = (
  { reach, role }: SharedVisit,
  partnerTeamName: Option.Option<string>
) => ({
  viewer: role,
  ...optionalField(partnerTeamName, "partnerTeamName"),
  conversationId: reach.host.id,
  conversationName: reach.host.name ?? reach.place.workspaceName,
  conversationKind: reach.host.kind,
  workspaceId: reach.place.workspaceId,
  workspaceName: reach.place.workspaceName,
  ...optionalField(
    Option.map(reach.seat, (seat) => toExternalId(seat.memberExternalId)),
    "viewerId"
  ),
  ...optionalField(sharerSlackUrlOf(reach.place), "sharerSlackUrl"),
  ...optionalField(reach.place.sharerName, "sharerName"),
});

export const objectOf = (
  target: ListTarget,
  frame: Frame,
  title: string
): SharedObject =>
  target._tag === "List"
    ? { _tag: "List", ...frame, fileId: target.fileId, title }
    : {
        _tag: "Item",
        ...frame,
        fileId: target.fileId,
        itemId: target.itemId,
        title,
      };

export const docOf = (
  frame: Frame,
  place: SharedPlace,
  canvas: CanvasSnapshot,
  authorName: string
): SharedDoc => ({
  _tag: "Doc",
  ...frame,
  fileId: place.fileId,
  title: place.title,
  authorName,
  editedAt: canvas.editedAt,
  snapshotAt: canvas.snapshotAt,
  blocks: docBlocks(canvas.html),
});
