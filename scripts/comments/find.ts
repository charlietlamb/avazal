import ts from "typescript";

export interface Comment {
  line: number;
  text: string;
}

const PRAGMA =
  /^\/[/*]\s*(biome-ignore|@ts-expect-error|@ts-nocheck)|^\/\/\/\s*<reference|licen[cs]e\. Copyright \(c\)/;

const LITERAL_KINDS = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
  ts.SyntaxKind.RegularExpressionLiteral,
  ts.SyntaxKind.JsxText,
]);

const scriptKind = (path: string) =>
  path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;

const findScriptComments = (path: string, source: string) => {
  const file = ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(path)
  );
  const ranges = new Map<number, ts.CommentRange>();
  const literals: [number, number][] = [];
  const collect = (found: ts.CommentRange[] | undefined) => {
    for (const range of found ?? []) {
      ranges.set(range.pos, range);
    }
  };
  const visit = (node: ts.Node) => {
    if (LITERAL_KINDS.has(node.kind)) {
      literals.push([node.getStart(file), node.end]);
    }
    collect(ts.getLeadingCommentRanges(source, node.pos));
    collect(ts.getTrailingCommentRanges(source, node.end));
    for (const child of node.getChildren(file)) {
      visit(child);
    }
  };
  visit(file);
  return [...ranges.values()]
    .filter(
      (range) =>
        !literals.some(([start, end]) => range.pos >= start && range.pos < end)
    )
    .sort((a, b) => a.pos - b.pos)
    .map((range) => ({
      line: file.getLineAndCharacterOfPosition(range.pos).line + 1,
      text: source.slice(range.pos, range.end),
    }));
};

const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

const findStyleComments = (source: string) =>
  [...source.matchAll(CSS_COMMENT)].map((match) => ({
    line: source.slice(0, match.index).split("\n").length,
    text: match[0],
  }));

export const findComments = (path: string, source: string): Comment[] =>
  (path.endsWith(".css")
    ? findStyleComments(source)
    : findScriptComments(path, source)
  ).filter((comment) => !PRAGMA.test(comment.text));
