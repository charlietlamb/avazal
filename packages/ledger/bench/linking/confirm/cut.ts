import { writeFileSync } from "node:fs";
import { buildConfirm, GENERATOR_VERSION } from "./build";
import { sealOf } from "./seal";

const seal = sealOf(
  buildConfirm(),
  GENERATOR_VERSION,
  new Date().toISOString()
);

writeFileSync(
  new URL("seal.json", import.meta.url),
  `${JSON.stringify(seal, null, 2)}\n`
);
console.log(seal.sha256, JSON.stringify(seal.counts));
