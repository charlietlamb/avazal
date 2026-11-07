import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ServerUnreachable } from "../../errors";
import { Authentication } from "../../principal";
import {
  LabelPreview,
  SmartLabel,
  SmartLabelId,
  SmartLabelInput,
  ThreadLabelRequest,
} from "../ai";

export class LabelLimitReached extends Schema.TaggedError<LabelLimitReached>()(
  "LabelLimitReached",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

export class LabelNameTaken extends Schema.TaggedError<LabelNameTaken>()(
  "LabelNameTaken",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

const LabelPath = Schema.Struct({ labelId: SmartLabelId });

export class LabelsApi extends HttpApiGroup.make("labels")
  .add(
    HttpApiEndpoint.get("list", "/v1/mail/labels").addSuccess(
      Schema.Array(SmartLabel)
    )
  )
  .add(
    HttpApiEndpoint.post("create", "/v1/mail/labels")
      .setPayload(SmartLabelInput)
      .addSuccess(SmartLabel, { status: 201 })
      .addError(LabelLimitReached)
      .addError(LabelNameTaken)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.put("update", "/v1/mail/labels/:labelId")
      .setPath(LabelPath)
      .setPayload(SmartLabelInput)
      .addSuccess(SmartLabel)
      .addError(HttpApiError.NotFound)
      .addError(LabelNameTaken)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.del("remove", "/v1/mail/labels/:labelId")
      .setPath(LabelPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("preview", "/v1/mail/labels/preview")
      .setPayload(SmartLabelInput)
      .addSuccess(LabelPreview)
  )
  .add(
    HttpApiEndpoint.put(
      "applyToThread",
      "/v1/mail/threads/:threadId/labels/:labelId"
    )
      .setPath(
        Schema.Struct({ threadId: Schema.String, labelId: SmartLabelId })
      )
      .setPayload(ThreadLabelRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ServerUnreachable)
  )
  .middleware(Authentication) {}
