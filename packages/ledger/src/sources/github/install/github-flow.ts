import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { Clock, Effect, Option, Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { selectOne, storeCall } from "../../../store/store-call";
import { githubRevision } from "./github-ingress-store";

const hash = (state: string) =>
  createHash("sha256").update(state).digest("hex");
const lifetime = 20 * 60_000;

export interface GithubInstallActor {
  readonly orgId: string;
  readonly sessionId: string;
  readonly userId: string;
}

const owned = ({ orgId, userId, sessionId }: GithubInstallActor) =>
  sql`org_id = ${orgId} and user_id = ${userId} and session_id = ${sessionId} and expires_at > now()`;

export const issueGithubState = (db: LedgerDb, actor: GithubInstallActor) =>
  Effect.gen(function* () {
    const state = `ledger_${randomBytes(32).toString("base64url")}`;
    const cutoff = new Date((yield* Clock.currentTimeMillis) + lifetime);
    yield* storeCall(() =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`delete from ledger.github_install_intents where expires_at <= now()`
        );
        await tx.execute(sql`insert into ledger.github_install_intents
          (state_hash, org_id, user_id, session_id, expires_at)
          values (${hash(state)}, ${actor.orgId}, ${actor.userId}, ${actor.sessionId}, ${cutoff})`);
      })
    );
    return state;
  });

export const advanceGithubState = (
  db: LedgerDb,
  actor: GithubInstallActor,
  state: string,
  installationId: string,
  verifier: string
) => {
  const next = `ledger_${randomBytes(32).toString("base64url")}`;
  return selectOne(
    db,
    Schema.Struct({ state_hash: Schema.String }),
    sql`
    update ledger.github_install_intents
    set state_hash = ${hash(next)}, installation_id = ${installationId}, verifier = ${verifier}
    where state_hash = ${hash(state)} and installation_id is null and ${owned(actor)}
    returning state_hash`
  ).pipe(Effect.map((row) => Option.map(row, () => next)));
};

export const consumeGithubState = (
  db: LedgerDb,
  actor: GithubInstallActor,
  state: string,
  step: "setup" | "callback"
) =>
  selectOne(
    db,
    Schema.Struct({
      installation_id: Schema.NullOr(Schema.String),
      verifier: Schema.NullOr(Schema.String),
      revision: Schema.String,
    }),
    sql`
    delete from ledger.github_install_intents as intent
    where state_hash = ${hash(state)} and
      (installation_id is null) = ${step === "setup"} and ${owned(actor)}
    returning installation_id, verifier, ${githubRevision(sql`intent.installation_id`)} as revision`
  );
