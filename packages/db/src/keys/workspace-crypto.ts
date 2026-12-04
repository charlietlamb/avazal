import { CryptoLive, CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Layer } from "effect";
import { DataKeyStoreLive } from "./data-key-store-live";

export const WorkspaceCryptoLive = CryptoLive.pipe(
  Layer.provide(DataKeyStoreLive)
);

export const WorkspaceCryptoMemoryKmsLive = CryptoMemoryKmsLive.pipe(
  Layer.provide(DataKeyStoreLive)
);
