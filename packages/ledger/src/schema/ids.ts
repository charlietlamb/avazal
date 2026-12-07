import { Schema } from "effect";
import { Text } from "./text";

export const hashedPattern = (prefix: string) => `^${prefix}_[0-9a-z]{26}$`;

const hashed = (prefix: string) =>
  Schema.String.pipe(Schema.pattern(new RegExp(hashedPattern(prefix))));

const named = (prefix: string) =>
  Text(96).pipe(Schema.pattern(new RegExp(`^${prefix}_[a-z0-9_-]+$`)));

export const OrganizationId = Text(96).pipe(Schema.brand("OrganizationId"));
export type OrganizationId = typeof OrganizationId.Type;

export const EventId = hashed("evt").pipe(Schema.brand("EventId"));
export type EventId = typeof EventId.Type;

export const WorkId = hashed("wrk").pipe(Schema.brand("WorkId"));
export type WorkId = typeof WorkId.Type;

export const AskId = hashed("ask").pipe(Schema.brand("AskId"));
export type AskId = typeof AskId.Type;

export const TriggerId = hashed("trg").pipe(Schema.brand("TriggerId"));
export type TriggerId = typeof TriggerId.Type;

export const FireId = hashed("fir").pipe(Schema.brand("FireId"));
export type FireId = typeof FireId.Type;

export const SourceId = named("src").pipe(Schema.brand("SourceId"));
export type SourceId = typeof SourceId.Type;

export const PersonId = named("per").pipe(Schema.brand("PersonId"));
export type PersonId = typeof PersonId.Type;

export const LogicalId = Text(512).pipe(Schema.brand("LogicalId"));
export type LogicalId = typeof LogicalId.Type;

export const Seq = Schema.NonNegativeInt.pipe(
  Schema.lessThanOrEqualTo(Number.MAX_SAFE_INTEGER)
);
