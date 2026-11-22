import {
  LinearFake,
  type LinearFakeOptions,
  makeLinearFake,
} from "@avazal/fakes/linear/linear-fake";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer } from "effect";
import { linearConfigAt } from "../src/linear-config";
import { LinearProviderLive } from "../src/linear-provider";

export const linearTestLayer = (options: LinearFakeOptions = {}) =>
  Layer.unwrapEffect(
    Effect.map(LinearFake, (fake) =>
      LinearProviderLive.pipe(
        Layer.provide(FetchHttpClient.layer),
        Layer.provide(
          linearConfigAt({
            origin: fake.baseUrl,
            clientId: fake.clientId,
            clientSecret: fake.clientSecret,
            webhookSecret: "unused",
          })
        )
      )
    )
  ).pipe(Layer.provideMerge(Layer.scoped(LinearFake, makeLinearFake(options))));

export const LinearTestLayer = linearTestLayer();
