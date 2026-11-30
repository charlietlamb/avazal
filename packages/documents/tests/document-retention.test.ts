import { expect, test } from "bun:test";

const bucketChanges = () =>
  Bun.spawnSync(
    [
      "bash",
      "-c",
      `source infra/server.sh
aws_() { return 1; }
change() { echo "$*"; }
ensure_bucket avazal-attachments`,
    ],
    { cwd: `${import.meta.dir}/../../..` }
  )
    .stdout.toString()
    .split("\n")
    .filter(Boolean);

test("server.sh never puts a lifecycle rule on the shared bucket", () => {
  const changes = bucketChanges();
  expect(changes.some((line) => line.includes("put-bucket-encryption"))).toBe(
    true
  );
  expect(changes.filter((line) => line.includes("lifecycle"))).toEqual([]);
});
