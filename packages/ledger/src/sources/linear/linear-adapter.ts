import { Effect, Option, Schema } from "effect";
import { linear } from "../../intake/schemes/linear";
import {
  MappedEvents,
  MappingFailed,
  type SourceAdapterShape,
} from "../source-adapter";
import { LINEAR_MAPPERS } from "./linear-mappers";

const decodeOutputs = Schema.decodeUnknown(MappedEvents);

export const linearAdapter: SourceAdapterShape = {
  basis: "linear",
  keptHeaders: ["linear-delivery", "linear-event"],
  mappable: false,
  scheme: linear,
  map: (delivery) => {
    const name = delivery.headers["linear-event"] ?? "";
    return Option.match(Option.fromNullable(LINEAR_MAPPERS.get(name)), {
      onNone: () => Effect.succeed([]),
      onSome: (mapper) => mapper(delivery.body),
    }).pipe(
      Effect.flatMap(decodeOutputs),
      Effect.mapError(
        () =>
          new MappingFailed({
            reason: `A ${name} delivery is not a valid Linear event`,
          })
      )
    );
  },
};
