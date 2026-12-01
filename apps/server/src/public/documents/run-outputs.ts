import type { ArtifactRow } from "@avazal/agents/repositories/artifact-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Artifacts } from "@avazal/agents/services/artifacts";
import {
  ArtifactId,
  type ArtifactInput,
} from "@avazal/schema/agents/runs/artifacts";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import type { PublicDocument } from "@avazal/schema/public/documents";
import { viewableUrl } from "@avazal/schema/refs/parsers/avazal";
import { HttpApiError } from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { currentRun } from "../automations/run-grant";

export const isRunOutput = Schema.is(ArtifactId);

const runIdOf = Schema.decodeUnknownSync(AgentRunId);

const withArtifacts = <A, E>(
  use: (
    artifacts: typeof Artifacts.Service,
    member: Member
  ) => Effect.Effect<A, E>
) =>
  Effect.all([Artifacts, CurrentMember]).pipe(
    Effect.flatMap(([artifacts, member]) => use(artifacts, member))
  );

const outputItem = (row: ArtifactRow, markdown?: string): PublicDocument => ({
  id: row.id,
  url: viewableUrl(row.organizationId, row.id),
  source: "avazal",
  title: row.title,
  kind: row.kind,
  parentId: null,
  revisionId: null,
  version: null,
  updatedAt: row.createdAt.toISOString(),
  conversation: null,
  run: runIdOf(row.runId),
  files: row.items,
  ...(markdown === undefined ? {} : { markdown }),
});

export const listRunOutputs = (run: AgentRunId | undefined, query?: string) =>
  withArtifacts((artifacts, member) => artifacts.recent(member, run)).pipe(
    Effect.map((rows) =>
      rows
        .filter(
          ({ title }) =>
            query === undefined ||
            title.toLowerCase().includes(query.toLowerCase())
        )
        .map((row) => outputItem(row))
    ),
    Effect.withSpan("PublicDocuments.listRunOutputs")
  );

const reportText = (row: ArtifactRow) =>
  row.kind === "report"
    ? withArtifacts((artifacts, member) =>
        artifacts.body(member, row.id, 0)
      ).pipe(
        Effect.map((body) =>
          Option.getOrUndefined(
            Option.map(body, ({ bytes }) => new TextDecoder().decode(bytes))
          )
        )
      )
    : Effect.succeed(undefined);

export const readRunOutput = (id: ArtifactId) =>
  withArtifacts((artifacts, member) => artifacts.rows(member, [id])).pipe(
    Effect.flatMap((rows) =>
      Option.match(Option.fromNullable(rows[0]), {
        onNone: () => Effect.fail(new HttpApiError.NotFound()),
        onSome: (row) =>
          Effect.map(reportText(row), (markdown) => outputItem(row, markdown)),
      })
    ),
    Effect.withSpan("PublicDocuments.readRunOutput")
  );

export const saveRunOutput = (input: ArtifactInput) =>
  Effect.all([RunStore, Artifacts, currentRun]).pipe(
    Effect.flatMap(([store, artifacts, grant]) =>
      store.row(grant.runId).pipe(
        Effect.flatMap(Effect.orDie),
        Effect.flatMap((run) => artifacts.save(run, input))
      )
    ),
    Effect.map((row) => outputItem(row)),
    Effect.withSpan("PublicDocuments.saveRunOutput")
  );
