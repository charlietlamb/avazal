import { orgScope } from "@avazal/crypto/scopes/scope";
import type { SealedBlobs } from "@avazal/crypto/sealing/sealed-registry";
import {
  type AnySealedTable,
  sealedTable,
} from "@avazal/crypto/sealing/sealed-table";
import { fileNode } from "@avazal/db/schema";
import { Schema } from "effect";
export const FileNodes = sealedTable(fileNode, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { name: Schema.String },
});
export const DocumentSealedTables: readonly AnySealedTable[] = [FileNodes];
export const DocumentSealedBlobs: readonly SealedBlobs[] = [
  { name: "document_content", scope: orgScope },
];
