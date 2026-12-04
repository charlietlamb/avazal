import { oneOf } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  primaryKey,
  real,
  text,
  varchar,
} from "drizzle-orm/pg-core";
import { hashedPattern } from "../../schema/ids";
import { EvidenceField, LinkOp, MAX_QUOTE } from "../../schema/link";
import { LogTier } from "../../schema/tier";
import { decidedByHumans, nextSeq, orgId, unitInterval } from "../columns";
import { ledger } from "../ledger-schema";

const anyOf = (path: string, values: readonly string[]) =>
  values.map((value) => `${path} == "${value}"`).join(" || ");

const keysOutside = (path: string, keys: readonly string[]) =>
  `'${path}.keyvalue() ? (!(${anyOf("@.key", keys)}))'`;

const wholeOffset = (path: string) =>
  `${path}.type() == "number" && ${path} >= 0 && ${path}.floor() == ${path}`;

const nonObject = `'$[*].type() ? (@ != "object")'`;

const invalidReference = `'$[*] ? (!(@.eventId.type() == "string" && @.eventId like_regex "${hashedPattern("evt")}") || (exists(@.field) && !(@.field.type() == "string" && (${anyOf("@.field", EvidenceField.literals)}))) || (exists(@.span) && !(@.span.type() == "object" && ${wholeOffset("@.span.start")} && ${wholeOffset("@.span.end")} && @.span.end > @.span.start && @.span.end - @.span.start <= ${MAX_QUOTE})))'`;

export const linkLog = ledger.table(
  "link_log",
  {
    orgId: orgId(),
    seq: nextSeq(),
    key: bytea("key").notNull(),
    op: text("op").notNull(),
    fromRef: text("from_ref").notNull(),
    toRef: text("to_ref").notNull(),
    rel: text("rel").notNull(),
    tier: text("tier").notNull(),
    confidence: real("confidence").notNull(),
    method: text("method").notNull(),
    linkerVersion: varchar("linker_version", { length: 40 }).notNull(),
    evidence: jsonb("evidence").notNull().default([]),
    evidenceHash: bytea("evidence_hash").notNull(),
    decidedBy: text("decided_by"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.seq] }),
    oneOf("link_log_op_check", table.op, LinkOp.literals),
    oneOf("link_log_tier_check", table.tier, LogTier.literals),
    check("link_log_confidence_check", unitInterval(table.confidence)),
    check(
      "link_log_evidence_check",
      sql`jsonb_typeof(${table.evidence}) = 'array' and jsonb_array_length(${table.evidence}) <= 20 and not jsonb_path_exists(${table.evidence}, ${sql.raw(nonObject)}) and not jsonb_path_exists(${table.evidence}, ${sql.raw(invalidReference)}) and not jsonb_path_exists(${table.evidence}, ${sql.raw(keysOutside("$[*]", ["eventId", "field", "span"]))}) and not jsonb_path_exists(${table.evidence}, ${sql.raw(keysOutside("$[*].span", ["start", "end"]))})`
    ),
    check(
      "link_log_decided_by_check",
      decidedByHumans(table.tier, table.decidedBy)
    ),
    index("link_log_key_idx").on(table.orgId, table.key, table.seq.desc()),
    index("link_log_pair_idx").on(table.orgId, table.fromRef, table.toRef),
  ]
);
