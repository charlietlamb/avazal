import { Schema } from "effect";

export const DataKeyId = Schema.UUID.pipe(Schema.brand("DataKeyId"));
export type DataKeyId = typeof DataKeyId.Type;

export const KEY_ID_BYTES = 16;

const DASH = /-/g;
const toDataKeyId = Schema.decodeSync(DataKeyId);

export const keyIdBytes = (id: DataKeyId): Buffer =>
  Buffer.from(id.replace(DASH, ""), "hex");

export const keyIdFromBytes = (bytes: Uint8Array): DataKeyId => {
  const hex = Buffer.from(bytes).toString("hex");
  return toDataKeyId(
    `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  );
};
