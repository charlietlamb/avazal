import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import asar from "@electron/asar";

const [archive, app] = process.argv.slice(2);
await writeFile(
  join(app, "package.json"),
  asar.extractFile(archive, "package.json")
);
asar.uncacheAll();
await asar.createPackage(app, archive);
const { headerString } = asar.getRawHeader(archive);
process.stdout.write(createHash("sha256").update(headerString).digest("hex"));
