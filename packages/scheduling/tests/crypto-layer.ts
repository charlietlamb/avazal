import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Clock, Effect, Layer } from "effect";

export const CryptoOnLiveClock = Layer.scopedContext(
  Effect.withClock(Layer.build(CryptoMemoryKmsLive), Clock.make())
);
