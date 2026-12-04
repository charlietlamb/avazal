import type { Database } from "@avazal/db/client";
import { workDevelopmentSuggestion } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { and, eq } from "drizzle-orm";

interface Scope {
  readonly generation: number;
  readonly organizationId: string;
  readonly workItemId: WorkItemId;
}

const query = tracedQuery("WorkDevelopmentSuggestions");
const current = ({ organizationId, workItemId, generation }: Scope) =>
  and(
    eq(workDevelopmentSuggestion.organizationId, organizationId),
    eq(workDevelopmentSuggestion.workItemId, workItemId),
    eq(workDevelopmentSuggestion.generation, generation)
  );

export const workDevelopmentSuggestionStore = (
  db: typeof Database.Service
) => ({
  list: (scope: Scope) =>
    query("list")(() =>
      db.select().from(workDevelopmentSuggestion).where(current(scope))
    ),
  save: (proposal: typeof workDevelopmentSuggestion.$inferInsert) =>
    query("save")(async () => {
      const [row] = await db
        .insert(workDevelopmentSuggestion)
        .values(proposal)
        .onConflictDoNothing()
        .returning();
      return row;
    }),
  reject: (scope: Scope, userId: string, id: string) =>
    query("reject")(() =>
      db
        .update(workDevelopmentSuggestion)
        .set({ rejected: true })
        .where(
          and(
            current(scope),
            eq(workDevelopmentSuggestion.id, id),
            eq(workDevelopmentSuggestion.suggestedByUserId, userId)
          )
        )
    ),
});
