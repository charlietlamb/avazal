import { Schema } from "effect";
import { DocumentRevision, FileNode } from "./documents";

export const DocumentNodes = Schema.Struct({ nodes: Schema.Array(FileNode) });
export const DocumentHistory = Schema.Struct({
  revisions: Schema.Array(DocumentRevision),
});
