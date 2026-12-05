import { DataKeyStore } from "@avazal/crypto/keys/data-keys/data-key-store";
import { sqlDataKeyStore } from "@avazal/crypto/keys/data-keys/sql-data-key-store";
import { Effect, Layer } from "effect";
import { Database } from "../client";
import { dataKey } from "../schema";

export const DataKeyStoreLive = Layer.effect(
  DataKeyStore,
  Effect.map(Database, (db) => sqlDataKeyStore(db, dataKey))
);
