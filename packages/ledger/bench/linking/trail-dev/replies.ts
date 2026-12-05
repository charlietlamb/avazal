import { writeFileSync } from "node:fs";
import { Schema } from "effect";
import { threadRootOf } from "../../../src/links/structural";
import { arenaTier } from "../arena/tiers";
import { isAcknowledgement } from "./acknowledgement";

if (process.env.LEDGER_OPEN_CONFIRM) {
  throw new Error("trail-dev reads dev only; unset LEDGER_OPEN_CONFIRM");
}

const [out, ...tiers] = process.argv.slice(2);
if (!out) {
  throw new Error("usage: replies.ts <out.jsonl> L1 L2 L3");
}
const rows: string[] = [];
for (const tier of tiers.map((arg) =>
  Schema.decodeUnknownSync(Schema.Literal("L1", "L2", "L3"))(arg)
)) {
  const { world, focals } = await arenaTier(tier, "dev");
  const linked = new Set(
    world.truth.links.map(({ fromSubject }) => fromSubject)
  );
  const counts = {
    replies: 0,
    topical: 0,
    "ack-with-gold": 0,
    "substantive-no-gold": 0,
  };
  for (const focal of focals) {
    const root = threadRootOf(focal);
    if (!focal.subject.startsWith("slack:") || root === focal.subject) {
      continue;
    }
    const topical = linked.has(root);
    const gold = linked.has(focal.subject);
    const ack = isAcknowledgement(focal.text ?? "");
    const defect =
      (ack && gold && "ack-with-gold") ||
      (!(ack || gold) && topical && "substantive-no-gold") ||
      undefined;
    counts.replies += 1;
    counts.topical += topical ? 1 : 0;
    if (defect) {
      counts[defect] += 1;
      rows.push(
        JSON.stringify({
          tier,
          defect,
          id: focal.id,
          subject: focal.subject,
          root,
        })
      );
    }
  }
  console.log(JSON.stringify({ tier, ...counts }));
}
writeFileSync(out, rows.map((row) => `${row}\n`).join(""));
