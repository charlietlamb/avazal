import { KeyRotationLive } from "@avazal/crypto/rotation/key-rotation";
import { SealedDatabase } from "@avazal/crypto/rotation/sealed-database";
import type { SealedRegistry } from "@avazal/crypto/sealing/sealed-registry";
import { Layer } from "effect";
import { Database } from "../client";

const SealedDatabaseLive = Layer.effect(SealedDatabase, Database);

export const WorkspaceKeyRotationLive = (registry: SealedRegistry) =>
  KeyRotationLive(registry).pipe(Layer.provide(SealedDatabaseLive));
