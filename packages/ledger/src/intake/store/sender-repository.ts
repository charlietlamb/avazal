import type { Brand } from "@avazal/brand/brand-profile";
import { sql } from "drizzle-orm";
import { WEBHOOK_NAME } from "../../sources/generic/webhook-name";
import type { LedgerDb } from "../../store/ledger-db";
import { storeCall } from "../../store/store-call";

export interface SenderTarget {
  readonly orgId: string;
  readonly sourceId: string;
}

export const claimSender = (
  db: LedgerDb,
  { orgId, sourceId }: SenderTarget,
  domain: string
) =>
  storeCall(async () => {
    const { rows } = await db.execute(sql`
      update ledger.sources set sender_domain = ${domain}
      where org_id = ${orgId} and id = ${sourceId} and kind = 'generic' and sender_domain is null
      returning id`);
    return rows.length > 0;
  });

export const brandSender = (
  db: LedgerDb,
  { orgId, sourceId }: SenderTarget,
  brand: Brand
) =>
  storeCall(() =>
    db.execute(sql`
      update ledger.sources
      set sender_name = ${brand.title},
        sender_logo = ${brand.logo},
        name = case when name = ${WEBHOOK_NAME} then coalesce(${brand.title}, name) else name end
      where org_id = ${orgId} and id = ${sourceId}`)
  );
