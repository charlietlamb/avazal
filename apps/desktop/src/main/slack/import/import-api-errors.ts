import { Schema } from "effect";

export class ImportApiFailed extends Schema.TaggedError<ImportApiFailed>()(
  "ImportApiFailed",
  { path: Schema.String, status: Schema.Number }
) {}

export class ImportApiMalformed extends Schema.TaggedError<ImportApiMalformed>()(
  "ImportApiMalformed",
  { path: Schema.String }
) {}

export class ImportRejected extends Schema.TaggedError<ImportRejected>()(
  "ImportRejected",
  {}
) {}

export type ImportApiError = ImportApiFailed | ImportApiMalformed;
