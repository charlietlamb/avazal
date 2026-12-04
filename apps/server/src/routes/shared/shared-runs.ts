import { type RunRow, viewOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import { organization, user } from "@avazal/db/schema";
import { isFinal } from "@avazal/harnesses/schema/run-state";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { stepText, transcriptSteps } from "@avazal/schema/agents/runs/describe";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  emptyTranscript,
  type Transcript,
} from "@avazal/schema/agents/runs/transcript";
import { OrganizationId } from "@avazal/schema/principal";
import type {
  SharedCard,
  SharedRun,
  SharedVisitor,
} from "@avazal/schema/shared/api";
import { eq } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";

const PARAGRAPH_BREAK = /\n\s*\n/;

export const sharedRunId = Schema.decodeUnknownOption(AgentRunId);

const paragraphs = (text: string) =>
  text
    .split(PARAGRAPH_BREAK)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

const answerOf = (transcript: Transcript) => {
  const text = transcript.parts.findLast(
    (part) => part._tag === "Text" && !part.streaming
  );
  if (text?._tag === "Text") {
    return paragraphs(text.text);
  }
  const report = transcript.parts.findLast((part) => part._tag === "Report");
  return report?._tag === "Report" ? paragraphs(report.summary) : [];
};

const runPage = (
  row: RunRow,
  transcript: Transcript,
  names: { readonly workspaceName: string; readonly runBy: string }
): SharedRun => {
  const view = viewOf(row);
  return {
    _tag: "Run",
    viewer: { _tag: "Member" },
    id: view.id,
    ...names,
    title: view.title,
    agentName: HARNESS_INFO[view.harness].name,
    state: view.state,
    startedAt: transcript.startedAt ?? view.createdAt,
    endedAt: isFinal(view.state)
      ? (transcript.updatedAt ?? view.updatedAt)
      : null,
    prompt:
      transcript.parts.find((part) => part._tag === "User")?.text ?? view.title,
    steps: transcriptSteps(transcript).map((step) => ({
      label: stepText(step),
      ...(step.summary === null ? {} : { detail: step.summary }),
    })),
    answer: answerOf(transcript),
  };
};

export const makeSharedRuns = Effect.gen(function* () {
  const db = yield* Database;
  const store = yield* RunStore;
  const membership = yield* Membership;

  const workspaceNameOf = (row: RunRow) =>
    Effect.promise(() =>
      db
        .select({ name: organization.name })
        .from(organization)
        .where(eq(organization.id, row.organizationId))
    ).pipe(Effect.map(([workspace]) => workspace?.name ?? "Avazal"));

  const runByOf = (row: RunRow) =>
    Effect.promise(() =>
      db
        .select({ name: user.name })
        .from(user)
        .where(eq(user.id, row.requesterUserId))
    ).pipe(Effect.map(([requester]) => requester?.name ?? "Someone"));

  const resolve = (visitor: SharedVisitor, id: AgentRunId) =>
    Effect.gen(function* () {
      const found = yield* store.row(id);
      if (Option.isNone(found)) {
        return { state: "gone" } satisfies SharedCard;
      }
      const row = found.value;
      const workspaceName = yield* workspaceNameOf(row);
      const closed = (state: SharedCard["state"]): SharedCard => ({
        state,
        kind: "run",
        workspaceName,
      });
      if (visitor._tag === "SignedOut") {
        return closed("sign_in");
      }
      const member = yield* membership.lookup(
        visitor.session.userId,
        OrganizationId.make(row.organizationId)
      );
      if (Option.isNone(member)) {
        return closed("request");
      }
      const [events, runBy] = yield* Effect.all(
        [store.events(row.organizationId, row.id, 0), runByOf(row)],
        { concurrency: "unbounded" }
      );
      return runPage(row, foldAll(emptyTranscript, events), {
        workspaceName,
        runBy,
      });
    }).pipe(Effect.withSpan("SharedRuns.resolve"));

  return { resolve };
});
