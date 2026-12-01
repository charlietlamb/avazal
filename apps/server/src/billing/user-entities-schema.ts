import { Schema } from "effect";

export const EntityOrganization = Schema.Struct({
  id: Schema.NonEmptyString,
  name: Schema.String,
});
export type EntityOrganization = typeof EntityOrganization.Type;

export const EntityMember = Schema.Struct({
  id: Schema.NonEmptyString,
  name: Schema.String,
});
export type EntityMember = typeof EntityMember.Type;

export const UserEntityOptions = Schema.Struct({
  selectors: Schema.NonEmptyArray(Schema.NonEmptyString),
  feature: Schema.String.pipe(Schema.pattern(/^[a-zA-Z0-9_-]+$/)),
  apply: Schema.Boolean,
});
export type UserEntityOptions = typeof UserEntityOptions.Type;

export class UserEntitiesFailed extends Schema.TaggedError<UserEntitiesFailed>()(
  "UserEntitiesFailed",
  { reason: Schema.String }
) {}

export const AutumnEntity = Schema.Struct({
  id: Schema.String,
  feature_id: Schema.NullOr(Schema.String),
});

export const AutumnEntityError = Schema.Struct({ code: Schema.String });

export const EntityFeature = Schema.Struct({
  id: Schema.String,
  type: Schema.String,
  consumable: Schema.Boolean,
});

export const EntityPlans = Schema.Struct({
  list: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      items: Schema.Array(
        Schema.Struct({
          feature_id: Schema.String,
          price: Schema.NullOr(Schema.Object),
        })
      ),
    })
  ),
});
