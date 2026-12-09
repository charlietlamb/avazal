import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { schemaIdMapping } from "./schema-id-mapping";

const baseTypes = new Set([
  "String",
  "UUID",
  "NonEmptyString",
  "NonEmptyTrimmedString",
]);
const wrappers = new Set(["Array", "NullOr", "optional", "optionalWith"]);

const member = (node: ts.Node, object: string) =>
  ts.isPropertyAccessExpression(node) &&
  ts.isIdentifier(node.expression) &&
  node.expression.text === object
    ? node.name.text
    : undefined;

const stringLeaf = (node: ts.Expression): ts.Expression => {
  if (
    !(
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    )
  ) {
    return node;
  }
  if (
    wrappers.has(member(node.expression, "Schema") ?? "") &&
    node.arguments[0]
  ) {
    return stringLeaf(node.arguments[0]);
  }
  return node.expression.name.text === "annotations"
    ? stringLeaf(node.expression.expression)
    : node;
};

const isStringSchema = (node: ts.Expression) =>
  baseTypes.has(member(node, "Schema") ?? "");

const brandAt = (node: ts.Expression): string | undefined => {
  if (
    !(
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    )
  ) {
    return;
  }
  const arg = node.arguments[0];
  if (
    node.expression.name.text !== "pipe" ||
    !isStringSchema(node.expression.expression) ||
    node.arguments.length !== 1 ||
    arg === undefined ||
    !ts.isCallExpression(arg) ||
    member(arg.expression, "Schema") !== "brand"
  ) {
    return;
  }
  const tag = arg.arguments[0];
  return tag && ts.isStringLiteral(tag) ? tag.text : undefined;
};

const pathAt = (node: ts.Node): string | undefined => {
  if (
    (ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node)) &&
    (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
  ) {
    return node.name.text;
  }
  if (
    ts.isCallExpression(node) &&
    member(node.expression, "Schema") === "TaggedStruct"
  ) {
    const tag = node.arguments[0];
    return tag && ts.isStringLiteral(tag) ? tag.text : undefined;
  }
  return;
};

export const rewriteSchemaIds = (
  file: string,
  text: string,
  mapping: Readonly<Record<string, string>>
) => {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const edits: { start: number; end: number; replacement: string }[] = [];
  const seen = new Set<string>();
  const rewriteField = (node: ts.PropertyAssignment, key: string) => {
    const brand = Object.hasOwn(mapping, key) ? mapping[key] : undefined;
    if (brand === undefined) {
      return;
    }
    if (seen.has(key)) {
      throw new TypeError(`${file}: duplicate mapped field ${key}`);
    }
    seen.add(key);
    const target = stringLeaf(node.initializer);
    const [base, named] = brand.split("=");
    if (
      isStringSchema(target) &&
      (!named || member(target, "Schema") === (base || "String"))
    ) {
      edits.push({
        start: target.getStart(source),
        end: target.getEnd(),
        replacement:
          named ??
          `${target.getText(source)}.pipe(Schema.brand(${JSON.stringify(brand)}))`,
      });
    } else if (
      !(named && ts.isIdentifier(target) && target.text === named) &&
      brandAt(target) !== brand
    ) {
      throw new TypeError(`${file}: unexpected schema for ${key}`);
    }
  };
  const visit = (node: ts.Node, path: readonly string[]) => {
    const part = pathAt(node);
    const next = part === undefined ? path : [...path, part];
    if (ts.isPropertyAssignment(node)) {
      rewriteField(node, next.join("."));
    }
    ts.forEachChild(node, (child) => visit(child, next));
  };
  visit(source, []);
  const missing = Object.keys(mapping).filter((key) => !seen.has(key));
  if (missing.length > 0) {
    throw new TypeError(`${file}: missing mapped fields ${missing.join(", ")}`);
  }
  return edits.reduceRight(
    (result, { start, end, replacement }) =>
      result.slice(0, start) + replacement + result.slice(end),
    text
  );
};

if (import.meta.main) {
  const [, , mode = "--check"] = process.argv;
  if (mode !== "--check" && mode !== "--write") {
    throw new TypeError(
      "Usage: bun scripts/codemods/schema-ids.ts [--check|--write]"
    );
  }
  const changes = Object.entries(schemaIdMapping).flatMap(([file, mapping]) => {
    const path = resolve(import.meta.dir, "../../packages/schema/src", file);
    const before = readFileSync(path, "utf8");
    const after = rewriteSchemaIds(file, before, mapping);
    return before === after ? [] : [{ file, path, after }];
  });
  for (const { file, path, after } of changes) {
    if (mode === "--write") {
      writeFileSync(path, after);
    } else {
      console.error(`${file}: pending ID migration`);
      process.exitCode = 1;
    }
  }
}
