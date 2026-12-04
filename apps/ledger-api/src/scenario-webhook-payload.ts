import { EventInput, text } from "@avazal/ledger/event";
import { HttpApiError } from "@effect/platform";
import { Effect, Schema } from "effect";

const safeString = (value: string) =>
  !value.includes("\0") && value.isWellFormed();

const boundedJson = (value: unknown, depth = 0): boolean => {
  if (typeof value === "string") {
    return value.length <= 65_536 && safeString(value);
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (value === null || typeof value === "boolean") {
    return true;
  }
  if (typeof value !== "object" || depth >= 16) {
    return false;
  }
  if (Array.isArray(value)) {
    return (
      value.length <= 100 &&
      value.every((item) => boundedJson(item, depth + 1))
    );
  }
  const fields = Object.entries(value);
  return (
    fields.length <= 100 &&
    fields.every(
      ([key, item]) =>
        key.length <= 256 && safeString(key) && boundedJson(item, depth + 1)
    )
  );
};

const decodePayload = Schema.decodeUnknown(
  Schema.parseJson(
    Schema.Struct({
      type: EventInput.fields.type,
      data: Schema.Struct({
        ...EventInput.omit("type", "idempotencyKey", "data").fields,
        id: text(200),
        metadata: Schema.optional(
          Schema.declare(
            (value): value is Readonly<Record<string, unknown>> =>
              typeof value === "object" &&
              value !== null &&
              !Array.isArray(value)
          )
        ),
      }),
    }).pipe(Schema.filter((payload) => boundedJson(payload)))
  ),
  { onExcessProperty: "error" }
);

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export const decodeScenarioEvent = (body: Uint8Array) =>
  Effect.gen(function* () {
    const json = yield* Effect.try({
      try: () => utf8.decode(body),
      catch: () => new HttpApiError.BadRequest(),
    });
    const {
      type,
      data: { id, metadata, ...event },
    } = yield* decodePayload(json).pipe(
      Effect.mapError(() => new HttpApiError.BadRequest())
    );
    return {
      ...event,
      type,
      idempotencyKey: id,
      ...(metadata === undefined ? {} : { data: metadata }),
    } satisfies EventInput;
  });
