import { Effect, Schema } from "effect";
import { UserEntityAutumn } from "./user-entities-autumn";
import { selectEntityOrganizations } from "./user-entities-options";
import { UserEntityRepository } from "./user-entities-repository";
import { UserEntitiesFailed, UserEntityOptions } from "./user-entities-schema";

export const provisionUserEntities = Effect.fn("UserEntities.provision")(
  function* (input: UserEntityOptions) {
    const options = yield* Schema.decodeUnknown(UserEntityOptions)(input).pipe(
      Effect.mapError(
        () => new UserEntitiesFailed({ reason: "Invalid provisioning options" })
      )
    );
    const repository = yield* UserEntityRepository;
    const autumn = yield* UserEntityAutumn;
    const organizations = yield* selectEntityOrganizations(
      options.selectors,
      yield* repository.organizations()
    );
    yield* autumn.validateFeature(options.feature);
    return yield* Effect.forEach(organizations, (org) =>
      Effect.gen(function* () {
        const members = yield* repository.members(org.id);
        return yield* Effect.forEach(members, (entity) =>
          Effect.gen(function* () {
            const exists = yield* autumn.exists(org.id, entity.id);
            const creationStatus = options.apply ? "created" : "would-create";
            if (!exists && options.apply) {
              yield* autumn.create(org.id, entity, options.feature);
              yield* autumn.exists(org.id, entity.id).pipe(
                Effect.filterOrFail(
                  Boolean,
                  () =>
                    new UserEntitiesFailed({
                      reason: `Creation could not be confirmed for ${org.id}/${entity.id}; inspect Autumn before rerunning`,
                    })
                )
              );
            }
            return {
              organization: org,
              entity,
              status: exists ? "preserved" : creationStatus,
            };
          })
        );
      })
    ).pipe(Effect.map((results) => results.flat()));
  }
);
