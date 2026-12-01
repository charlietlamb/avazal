import type { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import {
  type SharedCard,
  type SharedDoc,
  type SharedObject,
  type SharedRun,
  type SharedTarget,
  type SharedVisitor,
  sharedTarget,
} from "@avazal/schema/shared/api";
import { Array as Arr, Clock, type Context, Effect, Option } from "effect";
import type { CanvasSnapshot } from "../../repositories/canvas-snapshots";
import type {
  makeSharedPlaces,
  SharedPlace,
} from "../../repositories/shared-places";
import type { CanvasSnapshotsShape } from "./canvas-snapshots";
import { cardOf, type SharedReach } from "./shared-access";
import { docOf, frameOf, type ListTarget, objectOf } from "./shared-frame";
import { type makeSharedRuns, sharedRunId } from "./shared-runs";
import type {
  makeSharedStanding,
  SharedVisit,
  SharedWriter,
} from "./shared-standing";

export type Resolution = SharedObject | SharedRun | SharedDoc | SharedCard;

interface ResolveDeps {
  readonly places: Effect.Effect.Success<typeof makeSharedPlaces>;
  readonly runs: Effect.Effect.Success<typeof makeSharedRuns>;
  readonly snapshots: CanvasSnapshotsShape;
  readonly standings: ReturnType<typeof makeSharedStanding>;
  readonly surfaces: Context.Tag.Service<typeof ChatSurfaces>;
}

const GONE: SharedCard = { state: "gone" };

export const makeSharedResolve = ({
  places,
  runs,
  snapshots,
  standings,
  surfaces,
}: ResolveDeps) => {
  const { canvasStanding, standing } = standings;

  const partnerOf = ({ reach, role }: SharedVisit) =>
    role._tag === "Member"
      ? places.partnerTeamName(reach.place, reach.host)
      : Effect.succeedNone;

  const frameFor = (visit: SharedVisit) =>
    Effect.map(partnerOf(visit), (partner) => frameOf(visit, partner));

  const liveCanvas = (writer: SharedWriter, reach: SharedReach) =>
    surfaces
      .canvas(writer.session, writer.conversationId, reach.place.fileId)
      .pipe(
        Effect.flatMap((canvas) =>
          Effect.map(
            Clock.currentTimeMillis,
            (now): CanvasSnapshot => ({
              html: canvas.html,
              editedAt: canvas.editedAt,
              editedBy: canvas.editedBy,
              snapshotAt: new Date(now),
            })
          )
        ),
        Effect.option
      );

  const canvasOf = ({ reach, role, writer }: SharedVisit) =>
    Effect.flatMap(
      Option.match(
        Option.filter(writer, () => role._tag === "Member"),
        {
          onNone: () => Effect.succeedNone,
          onSome: (found) => liveCanvas(found, reach),
        }
      ),
      Option.match({
        onNone: () => snapshots.read(reach.place),
        onSome: (canvas) => Effect.succeedSome(canvas),
      })
    );

  const authorOf = (place: SharedPlace, canvas: CanvasSnapshot) =>
    Effect.map(
      canvas.editedBy === null
        ? Effect.succeedNone
        : places.memberName(place, canvas.editedBy),
      (name) =>
        Option.orElse(name, () => place.sharerName).pipe(
          Option.getOrElse(() => place.workspaceName)
        )
    );

  const titleOf = (target: ListTarget, place: SharedPlace) =>
    target._tag === "List"
      ? Effect.succeed(Option.some(place.title))
      : places.itemTitle(place, target.fileId, target.itemId);

  const resolveCanvas = (
    visitor: SharedVisitor,
    target: SharedTarget,
    link: string | undefined
  ) =>
    Effect.gen(function* () {
      const found = yield* places.places(target.fileId, "canvas");
      if (!Arr.isNonEmptyReadonlyArray(found)) {
        return GONE;
      }
      const { closed, place, visit } = yield* canvasStanding(
        visitor,
        found,
        link
      );
      if (Option.isNone(visit)) {
        return cardOf(closed, target, place);
      }
      const canvas = yield* canvasOf(visit.value);
      if (Option.isNone(canvas)) {
        yield* snapshots.request(place.workspaceId, place.fileId);
        return cardOf("pending", target, place);
      }
      const frame = yield* frameFor(visit.value);
      const author = yield* authorOf(place, canvas.value);
      return docOf(frame, place, canvas.value, author);
    });

  const resolveList = (visitor: SharedVisitor, target: ListTarget) =>
    Effect.gen(function* () {
      const found = yield* places.places(target.fileId, "list");
      if (!Arr.isNonEmptyReadonlyArray(found)) {
        return GONE;
      }
      const { closed, place, visit } = yield* standing(visitor, found);
      const title = yield* titleOf(target, place);
      if (Option.isNone(title)) {
        return GONE;
      }
      if (Option.isNone(visit)) {
        return cardOf(closed, target, place);
      }
      return objectOf(target, yield* frameFor(visit.value), title.value);
    });

  const resolveTarget = (
    visitor: SharedVisitor,
    id: string,
    link: string | undefined
  ) =>
    Option.match(sharedTarget(id), {
      onNone: (): Effect.Effect<Resolution> => Effect.succeed(GONE),
      onSome: (target): Effect.Effect<Resolution> =>
        target._tag === "Canvas"
          ? resolveCanvas(visitor, target, link)
          : resolveList(visitor, target),
    });

  const resolve = (
    visitor: SharedVisitor,
    id: string,
    link: string | undefined
  ): Effect.Effect<Resolution> =>
    Option.match(sharedRunId(id), {
      onNone: () => resolveTarget(visitor, id, link),
      onSome: (run): Effect.Effect<Resolution> => runs.resolve(visitor, run),
    }).pipe(Effect.withSpan("SharedObjects.resolve"));

  return { resolve };
};
