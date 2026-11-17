import { Schema } from "effect";

export const SharedFolder = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
});
export const DeviceFoldersChange = Schema.Union(
  Schema.TaggedStruct("List", {}),
  Schema.TaggedStruct("Add", {}),
  Schema.TaggedStruct("Remove", { id: Schema.String })
);
export type DeviceFoldersChange = typeof DeviceFoldersChange.Type;
export const DeviceFolders = Schema.Array(SharedFolder);
