import { Layer } from "effect";
import { CipherLive } from "./cipher";
import { DataKeyStoreLive } from "./data-key-store-live";
import type { KeyProvider } from "./key-provider";
import { type Keyring, KeyringLive } from "./keyring";
import { KmsKeyProviderLive } from "./kms-key-provider";
import { MemoryDataKeyStoreLive } from "./memory-data-key-store";
import { MemoryKeyProviderLive } from "./memory-key-provider";
import { SealedTablesLive } from "./sealed-tables";

const withAccessors = <E, R>(
  keyring: Layer.Layer<Keyring | KeyProvider, E, R>
) =>
  Layer.merge(CipherLive, SealedTablesLive).pipe(Layer.provideMerge(keyring));

export const CryptoLive = withAccessors(
  KeyringLive.pipe(
    Layer.provideMerge(KmsKeyProviderLive),
    Layer.provide(DataKeyStoreLive)
  )
);

export const CryptoMemoryKmsLive = withAccessors(
  KeyringLive.pipe(
    Layer.provideMerge(MemoryKeyProviderLive),
    Layer.provide(DataKeyStoreLive)
  )
);

export const CryptoMemoryLive = withAccessors(
  KeyringLive.pipe(
    Layer.provideMerge(MemoryKeyProviderLive),
    Layer.provide(MemoryDataKeyStoreLive)
  )
);
