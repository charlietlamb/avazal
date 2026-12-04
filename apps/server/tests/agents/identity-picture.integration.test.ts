import { expect } from "bun:test";
import {
  AgentIdentities,
  AgentIdentitiesLive,
} from "@avazal/auth/repositories/agent-identities";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { personaOf, picturePath } from "@avazal/schema/agents/identity";
import { DEFAULT_IDENTITY_SCOPES } from "@avazal/schema/agents/pick-identity";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option } from "effect";

const TestLayer = AgentIdentitiesLive.pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const ORIGIN = "https://api.avazal.test";
const PHOTO = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);

it.effect(
  "an uploaded picture is flagged, served at the persona's icon URL, and cleared by a generated one",
  () =>
    Effect.gen(function* () {
      const owner = yield* seedOrganization("identitypicture");
      const identities = yield* AgentIdentities;
      const created = yield* identities.create(owner, {
        name: "Claude",
        handle: "claude",
        instructions: "",
        permissions: [...DEFAULT_IDENTITY_SCOPES],
        reach: { _tag: "Owner" },
        audience: "owner",
        photo: PHOTO,
      });
      expect(created.uploaded).toBe(true);
      expect(personaOf(created, ORIGIN).avatarUrl).toBe(
        `${ORIGIN}${picturePath(created.picture)}`
      );
      expect(
        Option.getOrNull(yield* identities.photo(created.picture))
      ).toEqual(PHOTO);

      const generated = yield* identities.update(owner, created.id, {
        picture: "0123456789ab",
      });
      expect(generated.uploaded).toBe(false);
      expect(generated.picture).toBe("0123456789ab");
      expect(Option.isNone(yield* identities.photo(created.picture))).toBe(
        true
      );
    }).pipe(Effect.provide(TestLayer))
);
