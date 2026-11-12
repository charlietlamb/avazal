import { createHash } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { join, relative } from "node:path";

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface Result {
  code: string;
  map?: unknown;
}

interface Compiler {
  transform: {
    handler: (
      this: unknown,
      code: string,
      id: string,
      ...rest: unknown[]
    ) => Promise<unknown>;
  };
}

const cacheable = (result: unknown): result is Result =>
  typeof result === "object" &&
  result !== null &&
  typeof (result as Result).code === "string";

const prune = async (dir: string) => {
  const cutoff = Date.now() - MAX_AGE_MS;
  const names = await readdir(dir).catch(() => []);
  await Promise.all(
    names.map(async (name) => {
      const file = join(dir, name);
      if ((await stat(file)).mtimeMs < cutoff) {
        await rm(file, { force: true });
      }
    })
  );
};

/* The React Compiler pass is most of a production build. Its output depends only on
   the source and the compiler, so a rebuild reuses it for every unchanged file. */
export const compilerCache = async <P>(
  pending: Promise<P>,
  { dir, salt }: { dir: string; salt: string }
): Promise<P> => {
  const plugin = await pending;
  const { transform } = plugin as unknown as Compiler;
  const compile = transform.handler;
  await mkdir(dir, { recursive: true });
  await prune(dir);
  transform.handler = async function (code, id, ...rest) {
    const key = createHash("sha256")
      .update(`${salt}\0${relative(dir, id)}\0${code}`)
      .digest("hex");
    const file = join(dir, `${key}.json`);
    const hit = await readFile(file, "utf8").catch(() => undefined);
    if (hit) {
      const now = new Date();
      await utimes(file, now, now);
      return JSON.parse(hit) as Result;
    }
    const result = await compile.call(this, code, id, ...rest);
    if (cacheable(result)) {
      await writeFile(
        file,
        JSON.stringify({ code: result.code, map: result.map })
      );
    }
    return result;
  };
  return plugin;
};
