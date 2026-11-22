import { LinearFake, LinearFakeLive } from "@avazal/fakes/linear/linear-fake";
import { FetchHttpClient } from "@effect/platform";
import { ConfigProvider, Effect, Layer } from "effect";
import { LinearProviderLive } from "../src/linear-provider";

export const fakeLinearConfig = (fake: typeof LinearFake.Service) =>
  ConfigProvider.fromMap(
    new Map([
      ["LINEAR_API_ORIGIN", fake.baseUrl],
      ["LINEAR_APP_ORIGIN", fake.baseUrl],
      ["LINEAR_CLIENT_ID", fake.clientId],
      ["LINEAR_CLIENT_SECRET", fake.clientSecret],
    ])
  );

export const LinearTestLayer = Layer.unwrapEffect(
  Effect.map(LinearFake, (fake) =>
    LinearProviderLive.pipe(
      Layer.provide(FetchHttpClient.layer),
      Layer.provide(Layer.setConfigProvider(fakeLinearConfig(fake)))
    )
  )
).pipe(Layer.provideMerge(LinearFakeLive));
