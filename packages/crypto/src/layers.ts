import { Layer } from "effect";
import { DataKeyStoreLive } from "./keys/data-keys/data-key-store-live";
import { MemoryDataKeyStoreLive } from "./keys/data-keys/memory-data-key-store";
import { decryptOnlyKeyring } from "./keys/decrypt-only";
import type { KeyProvider } from "./keys/key-provider";
import { type Keyring, KeyringLive } from "./keys/keyring";
import { KmsKeyProviderLive } from "./keys/kms-key-provider";
import { MemoryKeyProviderLive } from "./keys/memory-key-provider";
import { CipherLive } from "./sealing/cipher";
import { SealedTablesLive } from "./sealing/sealed-tables";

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

export const CryptoDecryptOnlyLive = withAccessors(
  decryptOnlyKeyring(KmsKeyProviderLive, DataKeyStoreLive)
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
