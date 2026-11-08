import { ExternalId } from "@avazal/schema/chat/ids";

export const toId = (value: string | undefined): ExternalId | null =>
  value === undefined || value === "" ? null : ExternalId.make(value);

export const toIds = (values: readonly string[]): readonly ExternalId[] => [
  ...new Set(values.flatMap((value) => toId(value) ?? [])),
];

export const nonEmpty = (value: string | undefined): string | null =>
  value === undefined || value === "" ? null : value;
