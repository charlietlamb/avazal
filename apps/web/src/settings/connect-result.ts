import { Capability } from "@avazal/schema/mail/sending/deliverability";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";

const ConnectResult = Schema.Struct({
  error: Schema.NonEmptyTrimmedString,
  capability: Schema.optional(Capability),
});
type ConnectResult = typeof ConnectResult.Type;

export interface ConnectResultInput extends SearchSchemaInput {
  readonly capability?: unknown;
  readonly error?: unknown;
}

const decodeConnectResult = Schema.decodeUnknownOption(ConnectResult);

export const validateConnectResult = (
  search: ConnectResultInput
): Partial<ConnectResult> =>
  Option.getOrElse(decodeConnectResult(search), () => ({}));
