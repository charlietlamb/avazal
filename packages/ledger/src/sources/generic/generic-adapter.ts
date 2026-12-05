import { createHash } from "node:crypto";
import { Effect, Option, Schema } from "effect";
import { standardWebhooks } from "../../intake/schemes/standard-webhooks";
import {
  MAX_OUTPUTS,
  type MappedEvent,
  MappedEvents,
  MappingFailed,
  received,
  type SourceAdapterShape,
} from "../source-adapter";
import { read, readText, render, type Scope } from "./json-path";
import type { Mapping } from "./mapping";

const decodeOutputs = Schema.decodeUnknown(MappedEvents);

const failed = (reason: string) => new MappingFailed({ reason });

const contentSlot = (item: unknown) =>
  `content:${createHash("sha256").update(JSON.stringify(item)).digest("hex")}`;

const optional = <A>(key: string, value: Option.Option<A>) =>
  Option.match(value, {
    onNone: () => ({}),
    onSome: (found) => ({ [key]: found }),
  });

const mapItem = (mapping: Mapping, scope: Scope) =>
  Option.all({
    type: render(mapping.type, scope),
    subject: render(mapping.subject, scope),
    title: render(mapping.title, scope),
  }).pipe(
    Option.map((required) => ({
      slot: Option.getOrElse(
        Option.flatMap(Option.fromNullable(mapping.slot), (path) =>
          readText(path, scope)
        ),
        () => contentSlot(scope.item)
      ),
      refTier: "asserted" as const,
      ...optional(
        "eventKey",
        Option.flatMap(Option.fromNullable(mapping.eventKey), (key) =>
          render(key, scope)
        )
      ),
      event: {
        ...required,
        ...optional(
          "actor",
          Option.flatMap(Option.fromNullable(mapping.actor), (actor) =>
            render(actor, scope)
          )
        ),
        ...Object.assign(
          {},
          ...(["occurredAt", "text", "url", "data"] as const).map((field) =>
            optional(
              field,
              Option.flatMap(Option.fromNullable(mapping[field]), (path) =>
                read(path, scope)
              )
            )
          )
        ),
      },
    }))
  );

const itemsOf = (mapping: Mapping, body: unknown) =>
  mapping.each === undefined
    ? Option.some([body])
    : Option.filter(
        read(mapping.each, { item: body, root: body }),
        Array.isArray
      );

const mapped = (mapping: Mapping, body: unknown) =>
  Effect.gen(function* () {
    const items = yield* Option.match(itemsOf(mapping, body), {
      onNone: () =>
        Effect.fail(failed("The mapping's each path is not an array")),
      onSome: Effect.succeed,
    });
    if (items.length > MAX_OUTPUTS) {
      return yield* Effect.fail(
        failed(`A delivery maps to at most ${MAX_OUTPUTS} events`)
      );
    }
    return yield* Effect.forEach(items, (item) =>
      Option.match(mapItem(mapping, { item, root: body }), {
        onNone: () => Effect.fail(failed("A required mapped field is missing")),
        onSome: Effect.succeed,
      })
    );
  });

export const genericAdapter: SourceAdapterShape = {
  basis: "generic",
  keptHeaders: [],
  mappable: true,
  scheme: standardWebhooks,
  map: (delivery, { mapping }) =>
    (mapping === undefined
      ? Effect.succeed([received("generic", delivery, delivery.body)])
      : mapped(mapping, delivery.body)
    ).pipe(
      Effect.flatMap((outputs) =>
        decodeOutputs(outputs).pipe(
          Effect.mapError(() =>
            failed("A mapped event is not a valid envelope")
          )
        )
      ),
      Effect.map((outputs): readonly MappedEvent[] => outputs)
    ),
};
