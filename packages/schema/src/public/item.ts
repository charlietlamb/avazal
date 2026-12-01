import { Schema } from "effect";
import { Source } from "./ids";

export const ItemFields = {
  id: Schema.String.annotations({
    description: "The object's id. Every operation that takes it accepts it.",
  }),
  url: Schema.NullOr(Schema.String).annotations({
    description: "A link that opens the object where it lives.",
  }),
  source: Source,
};

export const DeletedId = Schema.String.annotations({
  description: "The id of the object that was deleted.",
});

export const Deleted = Schema.Struct({ id: DeletedId });
