import { Keyring } from "@avazal/crypto/keys/keyring";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { Context, Effect } from "effect";
import { Viewer, type ViewerShape } from "./viewer";

export type Sealed = Cipher | Keyring;

export const makeStoreMethods = (store: string) =>
  Effect.gen(function* () {
    const services = Context.make(Cipher, yield* Cipher).pipe(
      Context.add(Keyring, yield* Keyring)
    );

    const forOrg =
      (name: string, orgId: string) =>
      <A, E>(call: Effect.Effect<A, E, Sealed>) =>
        call.pipe(
          Effect.provide(services),
          Effect.withSpan(`${store}.${name}`, { attributes: { orgId } })
        );

    const asViewer = <A, E>(
      name: string,
      body: (viewer: ViewerShape) => Effect.Effect<A, E, Sealed>
    ) =>
      Effect.flatMap(Viewer, (viewer) =>
        forOrg(name, viewer.orgId)(body(viewer))
      );

    return { asViewer, forOrg, services };
  });
