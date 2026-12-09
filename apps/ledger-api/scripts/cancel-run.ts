import { createWorld } from "@workflow/world-postgres";
import pg from "pg";

const AGENT_NAMESPACE = `eve${Buffer.from("ledger-api").toString("hex")}`;
const QUEUE_PREFIX = /^__(.+)_wkf_workflow_$/;

const [runId, reason = "cancelled by an operator"] = process.argv.slice(2);
const connectionString = process.env.LEDGER_AGENT_DATABASE_URL;
if (!(runId && connectionString)) {
  console.error(
    "usage: LEDGER_AGENT_DATABASE_URL=… bun scripts/cancel-run.ts <runId> [reason]"
  );
  process.exit(1);
}

const { cancelRun } = await import(
  new URL(
    "../../compiled/@workflow/core/runtime.js",
    import.meta.resolve("eve/workflow/api")
  ).href
);

const db = new pg.Client({ connectionString });
await db.connect();
const jobs = async () =>
  (
    await db.query(
      `select j.id, j.attempts, j.max_attempts, j.locked_by, j.run_at, j.payload->>'prefix' as prefix
       from graphile_worker._private_jobs j
       where convert_from(decode(j.payload->>'data', 'base64'), 'utf8') like '%"' || $1 || '"%'`,
      [runId]
    )
  ).rows;

const found = await jobs();
const namespace =
  found
    .map(({ prefix }) => QUEUE_PREFIX.exec(prefix ?? "")?.[1])
    .find(Boolean) ?? AGENT_NAMESPACE;

process.env.WORKFLOW_QUEUE_NAMESPACE = namespace;
const world = createWorld({
  connectionString,
  jobPrefix: "workflow_",
  namespace,
  skipWorkers: true,
});
const before = await world.runs.get(runId, { resolveData: "none" });
console.log("before", { status: before.status, namespace, jobs: found });
if (before.status === "running" || before.status === "pending") {
  await cancelRun(world, runId, { cancelReason: reason });
}
const after = await world.runs.get(runId, { resolveData: "none" });
console.log("after", { status: after.status, jobs: await jobs() });
await db.end();
process.exit(after.status === "cancelled" ? 0 : 1);
