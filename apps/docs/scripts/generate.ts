import { mkdir, writeFile } from "node:fs/promises";
import { dirname, relative } from "node:path";
import { docsFiles } from "./reference";

for (const file of docsFiles()) {
  await mkdir(dirname(file.path), { recursive: true });
  await writeFile(file.path, file.content);
  console.log(`wrote ${relative(process.cwd(), file.path)}`);
}
