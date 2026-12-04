import { AutumnConfigLive } from "@avazal/billing/services/autumn-config";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { FetchHttpClient } from "@effect/platform";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer } from "effect";
import { provisionUserEntities } from "../src/billing/user-entities";
import { UserEntityAutumnLive } from "../src/billing/user-entities-autumn";
import { parseUserEntityOptions } from "../src/billing/user-entities-options";
import { UserEntityRepositoryLive } from "../src/billing/user-entities-repository";

const dependencies = Layer.mergeAll(
  UserEntityAutumnLive.pipe(
    Layer.provide(Layer.mergeAll(AutumnConfigLive, FetchHttpClient.layer))
  ),
  UserEntityRepositoryLive.pipe(
    Layer.provide(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
  )
);

Effect.gen(function* () {
  const options = yield* parseUserEntityOptions(process.argv.slice(2));
  yield* Console.log(
    `${options.apply ? "APPLY" : "DRY RUN"}: feature=${options.feature}. Entity creation increments this feature's usage; use an unpriced entity type.`
  );
  const results = yield* provisionUserEntities(options).pipe(
    Effect.provide(dependencies)
  );
  yield* Effect.forEach(results, ({ organization, entity, status }) =>
    Console.log(
      `${status}: ${organization.name} (${organization.id}) / ${entity.name} (${entity.id})`
    )
  );
  yield* Console.log(
    `${results.length} members inspected. ${options.apply ? "Finished." : "No changes made. Pass --apply after reviewing billing configuration."}`
  );
}).pipe(BunRuntime.runMain);
