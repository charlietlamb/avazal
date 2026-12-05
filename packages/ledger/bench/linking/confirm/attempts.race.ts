import { appendFileSync } from "node:fs";
import { syntheticCorpus } from "../corpora/synthetic/corpus";
import { loadConfirm } from "./index";

const [attemptsDir = "", claimsDir = "", sealSha256 = "", log = ""] =
  process.argv.slice(2);

try {
  loadConfirm({
    unseal: true,
    reason: "race",
    sealSha256,
    store: {
      attemptsDir,
      claimsDir,
      remote: "origin",
      publication: "ledger",
      watched: ["main"],
    },
    build: () => {
      appendFileSync(log, "built\n");
      return syntheticCorpus({ scale: 0.02 });
    },
  });
  appendFileSync(log, "won\n");
} catch (error) {
  appendFileSync(log, `lost: ${(error as Error).message}\n`);
}
