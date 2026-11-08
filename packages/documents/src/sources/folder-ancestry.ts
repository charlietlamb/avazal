import { fileNode } from "@avazal/db/schema";
import {
  DocumentInvalid,
  DocumentNotFound,
} from "@avazal/schema/documents/documents";
import { sql } from "drizzle-orm";
import type { DocumentTransaction } from "../repository";

interface AncestorRow extends Record<string, unknown> {
  readonly archived: boolean;
  readonly id: string;
  readonly kind: string;
  readonly looped: boolean;
}
const ancestors = (tx: DocumentTransaction, org: string, parentId: string) =>
  tx.execute<AncestorRow>(sql`
    with recursive chain(id, kind, parent_id, archived, depth) as (
      select id, kind, parent_id, archived_at is not null, 0
      from ${fileNode}
      where organization_id = ${org} and id = ${parentId}
      union all
      select node.id, node.kind, node.parent_id, node.archived_at is not null, chain.depth + 1
      from ${fileNode} node
      join chain on node.id = chain.parent_id and node.organization_id = ${org}
    ) cycle id set looped using path
    select id, kind, archived, looped from chain order by depth
  `);
export const requireParent = async (
  tx: DocumentTransaction,
  org: string,
  parentId: string | null,
  movingId?: string
) => {
  if (parentId === null) {
    return;
  }
  const { rows } = await ancestors(tx, org, parentId);
  if (rows.length === 0) {
    throw new DocumentNotFound();
  }
  for (const row of rows) {
    if (row.id === movingId || row.looped) {
      throw new DocumentInvalid({
        reason: "Folders cannot contain themselves",
      });
    }
    if (row.archived) {
      throw new DocumentNotFound();
    }
    if (row.kind !== "folder") {
      throw new DocumentInvalid({ reason: "Parent must be a folder" });
    }
  }
};
