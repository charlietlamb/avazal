import { Rejected } from "@avazal/chat/domain/errors";
import { ProfilePhotoRequest } from "@avazal/schema/chat/profile-photo";
import { Effect, Schema } from "effect";
import { Empty } from "../../schemas/responses";
import type { Caller, SlackWireShape } from "../../transport/wire";
import { mapWriteError } from "../../transport/write-errors";

export const setProfilePhoto = (
  wire: SlackWireShape,
  caller: Caller,
  input: ProfilePhotoRequest
) =>
  Effect.gen(function* () {
    const request = yield* Schema.validate(ProfilePhotoRequest)(input).pipe(
      Effect.mapError(
        () => new Rejected({ reason: "Choose a valid profile image and crop" })
      )
    );
    if (request._tag === "Remove") {
      return yield* wire
        .call("users.deletePhoto", {}, Empty, caller)
        .pipe(Effect.asVoid, Effect.mapError(mapWriteError));
    }
    const body = new FormData();
    body.append(
      "image",
      new Blob([Uint8Array.from(request.image)], { type: request.mimeType }),
      "profile-photo"
    );
    if (request.crop) {
      body.append("crop_x", String(request.crop.x));
      body.append("crop_y", String(request.crop.y));
      body.append("crop_w", String(request.crop.width));
    }
    yield* wire
      .call("users.setPhoto", {}, Empty, caller, body)
      .pipe(Effect.mapError(mapWriteError));
  }).pipe(
    Effect.withSpan("SlackProfilePhoto.set"),
    Effect.annotateLogs({ teamId: caller.teamId })
  );
