import { and, type SQL, sql } from "drizzle-orm";
import { storedKinds } from "../api/sources/wire-kinds";
import type { LogFilter } from "../schema/log-filters";
import { textArray } from "./pg-array";
import { appliedIdentity } from "./visible";

const byPerson = (people: readonly string[], asOfSeq: number) =>
  sql`exists (
    select 1 from ledger.identities i
    where i.org_id = e.org_id and i.actor = e.actor
      and i.person_id = any(${textArray(people)}) and ${appliedIdentity(asOfSeq)}
  )`;

const byKind = (
  kinds: NonNullable<LogFilter["sourceKind"]>,
  orgId: string
) =>
  sql`e.source_id = any(array(
    select s.id from ledger.sources s
    where s.org_id = ${orgId} and s.kind = any(${textArray(storedKinds(kinds))})
  ))`;

export const feedOnly = sql`not starts_with(e.type, 'avazal.work.') and not starts_with(e.subject, 'delivery:')`;

export const logFilters = (
  filter: LogFilter,
  orgId: string,
  asOfSeq: number
): SQL =>
  and(
    filter.person?.length ? byPerson(filter.person, asOfSeq) : undefined,
    filter.sourceKind?.length ? byKind(filter.sourceKind, orgId) : undefined
  ) ?? sql`true`;
