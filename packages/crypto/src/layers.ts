import { Layer } from "effect";
import { CipherLive } from "./cipher";
import { DataKeyStoreLive } from "./data-key-store-live";
import { type Keyring, KeyringLive } from "./keyring";
import { KmsKeyProviderLive } from "./kms-key-provider";
import { MemoryDataKeyStoreLive } from "./memory-data-key-store";
import { MemoryKeyProviderLive } from "./memory-key-provider";
import { SealedTablesLive } from "./sealed-tables";

const withAccessors = <E, R>(keyring: Layer.Layer<Keyring, E, R>) =>
  Layer.merge(CipherLive, SealedTablesLive).pipe(Layer.provideMerge(keyring));

export const CryptoLive = withAccessors(
  KeyringLive.pipe(
    Layer.provide(Layer.merge(DataKeyStoreLive, KmsKeyProviderLive))
  )
);

export const CryptoMemoryKmsLive = withAccessors(
  KeyringLive.pipe(
    Layer.provide(Layer.merge(DataKeyStoreLive, MemoryKeyProviderLive))
  )
);

export const CryptoMemoryLive = withAccessors(
  KeyringLive.pipe(
    Layer.provide(Layer.merge(MemoryDataKeyStoreLive, MemoryKeyProviderLive))
  )
);
