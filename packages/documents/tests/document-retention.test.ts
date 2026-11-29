import { expect, test } from "bun:test";
import { revisionObjectKey } from "../src/repositories/content-store";

const LIFECYCLE_ARG = /--lifecycle-configuration (\{.*\}) --bucket/;

interface LifecycleRule {
  readonly Expiration?: { readonly Days: number };
  readonly Filter: { readonly Prefix: string };
  readonly Status: string;
}

const appliedLifecycle = (): readonly LifecycleRule[] => {
  const run = Bun.spawnSync(
    [
      "bash",
      "-c",
      `source infra/server.sh
aws_() { return 1; }
change() { echo "$*"; }
ensure_bucket avazal-attachments`,
    ],
    { cwd: `${import.meta.dir}/../../..` }
  );
  const line = run.stdout
    .toString()
    .split("\n")
    .find((entry) => entry.includes("put-bucket-lifecycle-configuration"));
  const json = line?.match(LIFECYCLE_ARG)?.[1];
  return json ? (JSON.parse(json) as { Rules: LifecycleRule[] }).Rules : [];
};

test("the shared bucket lifecycle never expires document bodies", () => {
  const rules = appliedLifecycle();
  const key = revisionObjectKey({
    organizationId: "org_1",
    documentId: "doc_1",
    id: "drev_1",
  });
  expect(rules.length).toBeGreaterThan(0);
  expect(
    rules.filter(
      (rule) =>
        rule.Status === "Enabled" &&
        rule.Expiration !== undefined &&
        key.startsWith(rule.Filter.Prefix)
    )
  ).toEqual([]);
});
