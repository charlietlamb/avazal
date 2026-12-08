import { sql } from "drizzle-orm";
import { liveAt } from "../../store/visible";

export const liveCandidate = (asOfSeq: number) => sql`exists (
  select 1 from ledger.current_versions cv
  join ledger.version_log vl on vl.org_id = cv.org_id and vl.seq = cv.seq
  where cv.org_id = e.org_id and cv.logical_id = e.logical_id
    and cv.event_id = e.id and ${liveAt("cv", asOfSeq)} and vl.change = 'append'
)`;
