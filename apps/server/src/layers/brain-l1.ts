import { GrantsLive } from "@avazal/access/grants";
import { Layer } from "effect";
import { AccessLive } from "../access-live";

export const BrainL1Live = GrantsLive.pipe(Layer.provideMerge(AccessLive));
