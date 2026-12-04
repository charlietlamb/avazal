import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Layer } from "effect";
import { DataKeyStoreLive } from "./data-key-store-live";

export const WorkspaceCryptoMemoryKmsLive = CryptoMemoryKmsLive.pipe(
  Layer.provide(DataKeyStoreLive)
);
