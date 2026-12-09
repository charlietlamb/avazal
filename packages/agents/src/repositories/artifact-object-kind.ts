import { Database } from "@avazal/db/client";
import { organization } from "@avazal/db/schema";
import { HarnessId } from "@avazal/harnesses/schema/harness";
import { ArtifactId } from "@avazal/schema/agents/runs/artifacts";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { OrganizationId } from "@avazal/schema/principal";
import { objectKind, summariesByRef } from "@avazal/schema/refs/object-kinds";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { viewableUrl } from "@avazal/schema/refs/parsers/avazal";
import { matchesTitle, typeAheadQuery } from "@avazal/schema/refs/title-match";
import { eq } from "drizzle-orm";
import { Array as Arr, Brand, Effect, Option, Schema } from "effect";
import { Artifacts } from "../services/artifacts";
import type { ArtifactRow } from "./artifact-rows";
import type { RunRow } from "./run-rows";
import { RunStore } from "./run-store";

const artifactWorkspaceId = Brand.nominal<OrganizationId>();

const isArtifactId = Schema.is(ArtifactId);

const runIdOf = Schema.decodeUnknownSync(AgentRunId);
const harnessOf = Schema.decodeUnknownSync(HarnessId);

const sourceOf = ({ source }: RunRow) =>
  source._tag === "Direct" ? null : source.label;

const summaryOf = (
  row: ArtifactRow,
  run: RunRow,
  workspaceName: string
): ObjectSummary => ({
  _tag: "Artifact",
  id: row.id,
  url: viewableUrl(row.organizationId, row.id),
  title: row.title,
  kind: row.kind,
  workspaceId: artifactWorkspaceId(row.organizationId),
  workspaceName,
  runId: runIdOf(row.runId),
  harness: harnessOf(run.harness),
  source: sourceOf(run),
  items: row.items,
  createdAt: row.createdAt,
});

export const makeArtifactObjectKind = Effect.gen(function* () {
  const db = yield* Database;
  const artifacts = yield* Artifacts;
  const runs = yield* RunStore;

  const workspaceName = (organizationId: string) =>
    Effect.promise(() =>
      db
        .select({ name: organization.name })
        .from(organization)
        .where(eq(organization.id, organizationId))
    ).pipe(Effect.map((found) => found[0]?.name ?? "Workspace"));

  return objectKind({
    prefix: "aart",
    tags: [],
    search: (viewer, text, limit) =>
      artifacts.recent(viewer).pipe(
        Effect.map((rows) => {
          const wanted = typeAheadQuery(text);
          return rows
            .filter(({ title }) => matchesTitle(wanted, title))
            .slice(0, limit)
            .map(({ id }) => id);
        }),
        Effect.withSpan("ArtifactObjectKind.search")
      ),
    resolve: (viewer, refs) =>
      Effect.gen(function* () {
        const rows = yield* artifacts.rows(
          viewer,
          refs.flatMap((ref) => (isArtifactId(ref.id) ? [ref.id] : []))
        );
        const name = yield* workspaceName(viewer.organizationId);
        const summaries = new Map<string, ObjectSummary>(
          Arr.getSomes(
            yield* Effect.forEach(rows, (row) =>
              Effect.map(
                runs.row(row.runId),
                Option.map(
                  (run) => [row.id, summaryOf(row, run, name)] as const
                )
              )
            )
          )
        );
        return summariesByRef(refs, ({ id }) => summaries.get(id));
      }).pipe(Effect.withSpan("ArtifactObjectKind.resolve")),
  });
});
