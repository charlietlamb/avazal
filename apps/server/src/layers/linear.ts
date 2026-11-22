import { LinearProviderLive } from "@avazal/linear/linear-provider";
import { LinearConnectionsLive } from "@avazal/linear/repositories/linear-connections";
import { Layer } from "effect";

export const LinearLive = LinearConnectionsLive.pipe(
  Layer.provideMerge(LinearProviderLive)
);
