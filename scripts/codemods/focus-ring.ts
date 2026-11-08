import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";

const MODULE = "@avazal/ui/lib/keyboard/focus";

const SOURCE_FILE = /\.tsx?$/;

const RING = "focus-visible:ring-2 focus-visible:ring-ring/30";

const PATTERNS = [
  {
    name: "FOCUS_RING_INSET",
    regex: new RegExp(
      `(?<![\\w:/-])${escapeRegex(`${RING} focus-visible:ring-inset`)}(?![\\w/-])`,
      "g"
    ),
  },
  {
    name: "FOCUS_RING",
    regex: new RegExp(`(?<![\\w:/-])${escapeRegex(RING)}(?![\\w/-])`, "g"),
  },
] as const;

type ConstantName = (typeof PATTERNS)[number]["name"];

interface Edit {
  readonly end: number;
  readonly start: number;
  readonly text: string;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

function substitute(body: string, used: Set<ConstantName>) {
  let next = body;
  for (const pattern of PATTERNS) {
    next = next.replace(pattern.regex, () => {
      used.add(pattern.name);
      return `\${${pattern.name}}`;
    });
  }
  return next;
}

function hasMatch(body: string) {
  return PATTERNS.some((pattern) => {
    pattern.regex.lastIndex = 0;
    return pattern.regex.test(body);
  });
}

function escapeTemplate(body: string) {
  return body
    .replace(/\\/g, "\\\\")
    .replace(/`/g, "\\`")
    .replace(/\$\{/g, "\\${");
}

function collectEdits(source: ts.SourceFile, used: Set<ConstantName>) {
  const edits: Edit[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      return;
    }
    if (
      ts.isJsxAttribute(node) &&
      node.initializer !== undefined &&
      ts.isStringLiteral(node.initializer) &&
      hasMatch(node.initializer.text)
    ) {
      const body = substitute(escapeTemplate(node.initializer.text), used);
      edits.push({
        start: node.initializer.getStart(source),
        end: node.initializer.getEnd(),
        text: `{\`${body}\`}`,
      });
      return;
    }
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      hasMatch(node.text)
    ) {
      const body = substitute(escapeTemplate(node.text), used);
      edits.push({
        start: node.getStart(source),
        end: node.getEnd(),
        text: `\`${body}\``,
      });
      return;
    }
    if (
      (ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)) &&
      hasMatch(node.text)
    ) {
      const raw = node.getText(source);
      const opener = ts.isTemplateHead(node) ? "`" : "}";
      const closer = ts.isTemplateTail(node) ? "`" : "${";
      const inner = raw.slice(opener.length, raw.length - closer.length);
      edits.push({
        start: node.getStart(source),
        end: node.getEnd(),
        text: `${opener}${substitute(inner, used)}${closer}`,
      });
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return edits;
}

function withImport(
  text: string,
  source: ts.SourceFile,
  used: Set<ConstantName>
) {
  const existing = source.statements.find(
    (statement): statement is ts.ImportDeclaration =>
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === MODULE
  );
  const bindings = existing?.importClause?.namedBindings;
  const names = new Set<string>(used);
  if (bindings !== undefined && ts.isNamedImports(bindings)) {
    for (const element of bindings.elements) {
      names.add(element.name.text);
    }
  }
  const line = `import { ${[...names].sort().join(", ")} } from "${MODULE}";`;
  if (existing !== undefined) {
    return (
      text.slice(0, existing.getStart(source)) +
      line +
      text.slice(existing.getEnd())
    );
  }
  const imports = source.statements.filter(ts.isImportDeclaration);
  const anchor = imports.at(-1);
  if (anchor === undefined) {
    return `${line}\n${text}`;
  }
  const end = anchor.getEnd();
  return `${text.slice(0, end)}\n${line}${text.slice(end)}`;
}

function transform(path: string, text: string) {
  const kind = path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    true,
    kind
  );
  const used = new Set<ConstantName>();
  const edits = collectEdits(source, used);
  if (edits.length === 0) {
    return text;
  }
  let next = text;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    next = next.slice(0, edit.start) + edit.text + next.slice(edit.end);
  }
  const reparsed = ts.createSourceFile(
    path,
    next,
    ts.ScriptTarget.Latest,
    true,
    kind
  );
  return withImport(next, reparsed, used);
}

function files(root: string): string[] {
  if (statSync(root).isFile()) {
    return [root];
  }
  return readdirSync(root).flatMap((entry) => {
    if (entry === "node_modules" || entry.startsWith(".")) {
      return [];
    }
    const path = join(root, entry);
    if (statSync(path).isDirectory()) {
      return files(path);
    }
    return SOURCE_FILE.test(entry) && !entry.endsWith(".d.ts") ? [path] : [];
  });
}

const roots = process.argv.slice(2);
if (roots.length === 0) {
  process.stderr.write("usage: bun scripts/codemods/focus-ring.ts <path>...\n");
  process.exit(1);
}

const changed = roots
  .flatMap((root) => files(resolve(root)))
  .filter((path) => !path.endsWith("packages/ui/src/lib/keyboard/focus.ts"))
  .filter((path) => {
    const text = readFileSync(path, "utf8");
    const next = transform(path, text);
    if (next === text) {
      return false;
    }
    writeFileSync(path, next);
    return true;
  });

process.stderr.write(`focus-ring: ${changed.length} file(s) updated\n`);
process.stdout.write(`${JSON.stringify(changed)}\n`);
