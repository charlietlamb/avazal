import { workDevelopment } from "@avazal/db/schema";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import type { CompletionTransaction } from "./work-completion-store";
import { developmentItem } from "./work-development-fence";

export type NewLink = Omit<
  typeof workDevelopment.$inferInsert,
  "projection" | "revision"
>;
const linkedAt = (target: NewLink) => target.linkedAt ?? target.observedAt;
export type DevelopmentProjection = Omit<WorkDevelopment, "version">;

export const saveDevelopmentLink = async (
  tx: CompletionTransaction,
  target: NewLink,
  projection: DevelopmentProjection,
  previous?: typeof workDevelopment.$inferSelect
) => {
  const version = (previous?.revision ?? 0) + 1;
  const values = {
    ...target,
    linkedAt: linkedAt(target),
    pollAttemptedAt: null,
    revision: version,
    projection: { ...projection, version },
  };
  if (previous) {
    const [updated] = await tx
      .update(workDevelopment)
      .set(values)
      .where(developmentItem(target))
      .returning();
    return updated?.projection ?? null;
  }
  const [inserted] = await tx
    .insert(workDevelopment)
    .values(values)
    .onConflictDoNothing()
    .returning();
  return inserted?.projection ?? null;
};
