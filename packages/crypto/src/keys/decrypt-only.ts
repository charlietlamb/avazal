import { Effect, Layer, Schema } from "effect";
import { DataKeyStore } from "./data-keys/data-key-store";
import { KeyProvider } from "./key-provider";
import { KeyringLive } from "./keyring";

export class DecryptOnly extends Schema.TaggedError<DecryptOnly>()(
  "DecryptOnly",
  { operation: Schema.String }
) {}

const refuse = (operation: string) => () =>
  Effect.die(new DecryptOnly({ operation }));

const DecryptOnlyProvider = Layer.effect(
  KeyProvider,
  Effect.map(KeyProvider, (provider) =>
    KeyProvider.of({ unwrap: provider.unwrap, generate: refuse("generate") })
  )
);

const ReadOnlyStore = Layer.effect(
  DataKeyStore,
  Effect.map(DataKeyStore, (store) =>
    DataKeyStore.of({
      byId: store.byId,
      scopeKeys: store.scopeKeys,
      retiredBy: store.retiredBy,
      insertCurrent: refuse("insertCurrent"),
      rotate: refuse("rotate"),
      reserveSeals: refuse("reserveSeals"),
      destroyKey: refuse("destroyKey"),
      destroyScope: refuse("destroyScope"),
    })
  )
);

export const decryptOnlyKeyring = <E1, R1, E2, R2>(
  provider: Layer.Layer<KeyProvider, E1, R1>,
  store: Layer.Layer<DataKeyStore, E2, R2>
) =>
  KeyringLive.pipe(
    Layer.provideMerge(DecryptOnlyProvider.pipe(Layer.provide(provider))),
    Layer.provide(ReadOnlyStore.pipe(Layer.provide(store)))
  );
