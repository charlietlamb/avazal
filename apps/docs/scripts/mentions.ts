import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { publicOperations } from "@avazal/schema/public/catalog";
import {
  API_KEY_ENV,
  API_ORIGIN,
  API_URL_ENV,
  operationOf,
} from "@avazal/schema/public/endpoints";
import { FACTS } from "./facts";

const MENTION = /(?<!<)\b([a-z]+)[._]([a-z][a-z_]*)\b/g;

/* The operations a page names, as resource.verb, in the order they first appear. */
export const operationsMentioned = (text: string) => [
  ...new Set(
    [...text.matchAll(MENTION)].map(
      ([, resource, verb]) => `${resource}.${verb}`
    )
  ),
];
const API_HOST = /https?:\/\/api\.[a-z.]+[^\s"'`)]*/g;
const HEADER = /\bx-[a-z]+(?:-[a-z]+)+\b/g;
const LOOPBACK = /\b127\.0\.0\.1(?::\d+)?/g;
const ENV = /\bAVAZAL_[A-Z_]+\b/g;
const APP_PATH = /\/Applications\/Avazal\.app\/[^\s`"']+/g;
const FENCE = /^\s*```/;
const ENVS: readonly string[] = [API_KEY_ENV, API_URL_ENV];

const operations = () => {
  const keys = publicOperations().map((operation) =>
    operationOf(operation.path)
  );
  return {
    known: new Set([...keys, ...publicOperations().map(({ name }) => name)]),
    resources: new Set(keys.map((key) => key.split(".")[0])),
  };
};

export const unknownOperations = (text: string) => {
  const { known, resources } = operations();
  return [...text.matchAll(MENTION)]
    .filter(([name, resource]) => resources.has(resource) && !known.has(name))
    .map(([name]) => `unknown operation or tool ${name}`);
};

const splitFences = (text: string) => {
  const prose: string[] = [];
  const code: string[] = [];
  let inFence = false;
  for (const line of text.split("\n")) {
    if (FENCE.test(line)) {
      inFence = !inFence;
    } else {
      (inFence ? code : prose).push(line);
    }
  }
  return { prose: prose.join("\n"), code: code.join("\n") };
};

const factName = (value: string) =>
  Object.entries(FACTS).find(([, fact]) => fact === value)?.[0];

const restated = (prose: string) => [
  ...[
    ...prose.matchAll(API_HOST),
    ...prose.matchAll(HEADER),
    ...prose.matchAll(ENV),
    ...prose.matchAll(APP_PATH),
  ].map(
    ([match]) =>
      `${match} restates a fact: import ${factName(match) ?? "it"} from /snippets/facts.mdx`
  ),
  ...[...prose.matchAll(LOOPBACK)].map(
    ([match]) =>
      `${match} restates a fact: import localMcpUrl from /snippets/facts.mdx`
  ),
];

const staleInCode = (code: string) => [
  ...[...code.matchAll(API_HOST)]
    .filter(([url]) => !url.startsWith(API_ORIGIN))
    .map(([url]) => `${url} does not start with ${API_ORIGIN}`),
  ...[...code.matchAll(ENV)]
    .filter(([name]) => !ENVS.includes(name))
    .map(([name]) => `${name} is not ${ENVS.join(" or ")}`),
  ...[
    ...code.matchAll(HEADER),
    ...code.matchAll(LOOPBACK),
    ...code.matchAll(APP_PATH),
  ].map(([match]) => `${match} belongs in a generated snippet`),
];

export const problemsIn = (text: string) => {
  const { prose, code } = splitFences(text);
  return [...unknownOperations(text), ...restated(prose), ...staleInCode(code)];
};

const pagesIn = async (dir: string): Promise<readonly string[]> => {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        return ["node_modules", "snippets"].includes(entry.name)
          ? []
          : pagesIn(path);
      }
      return entry.name.endsWith(".mdx") ? [path] : [];
    })
  );
  return nested.flat();
};

export const handWrittenProblems = async (
  root: string,
  generated: readonly string[]
) => {
  const pages = (await pagesIn(root)).filter(
    (page) => !generated.includes(page)
  );
  const found = await Promise.all(
    pages.map(async (page) =>
      problemsIn(await readFile(page, "utf8")).map(
        (problem) => `${relative(root, page)}: ${problem}`
      )
    )
  );
  return found.flat();
};

export const unguidedOperations = async (guides: string) => {
  const pages = await pagesIn(guides);
  const texts = await Promise.all(pages.map((page) => readFile(page, "utf8")));
  const mentioned = new Set(texts.flatMap(operationsMentioned));
  return publicOperations()
    .map((operation) => operationOf(operation.path))
    .filter((key) => !mentioned.has(key))
    .toSorted();
};
