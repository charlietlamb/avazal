import { DocumentId } from "@avazal/schema/documents/documents";
import { Option, Schema } from "effect";

const decode = Schema.decodeUnknownOption(DocumentId);
export const validateFilesSearch = (search: Record<string, unknown>) => ({
  document: Option.getOrUndefined(decode(search.document)),
});
