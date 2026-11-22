import { orgScope } from "@avazal/crypto/scopes/scope";
import {
  type AnySealedTable,
  sealedTable,
} from "@avazal/crypto/sealing/sealed-table";
import { linearConnection } from "@avazal/db/schema";
import { Schema } from "effect";

export const SealedLinearConnections = sealedTable(linearConnection, {
  scope: ["organizationId", orgScope],
  rowId: ["organizationId"],
  cells: { accessToken: Schema.String, refreshToken: Schema.String },
});

export const LinearSealedTables: readonly AnySealedTable[] = [
  SealedLinearConnections,
];
