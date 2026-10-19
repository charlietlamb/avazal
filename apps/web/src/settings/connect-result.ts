import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";

const ConnectResult = Schema.Struct({ error: Schema.NonEmptyTrimmedString });
type ConnectResult = typeof ConnectResult.Type;

export interface ConnectResultInput extends SearchSchemaInput {
  readonly error?: unknown;
}

const decodeConnectResult = Schema.decodeUnknownOption(ConnectResult);

export const validateConnectResult = (
  search: ConnectResultInput
): Partial<ConnectResult> =>
  Option.getOrElse(decodeConnectResult(search), () => ({}));
