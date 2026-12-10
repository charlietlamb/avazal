import ts from "typescript";

interface Heuristic {
  line: number;
  text: string;
}

const WINDOW_CONSTANT = /(_SECONDS|WINDOW)/;

const isHeuristic = (node: ts.Node) =>
  node.kind === ts.SyntaxKind.RegularExpressionLiteral ||
  (ts.isNewExpression(node) && node.expression.getText() === "RegExp") ||
  (ts.isVariableDeclaration(node) &&
    ts.isIdentifier(node.name) &&
    WINDOW_CONSTANT.test(node.name.text)) ||
  ((ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node)) &&
    node.text.includes("make_interval"));

export const findHeuristics = (path: string, source: string) => {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const found: Heuristic[] = [];
  const visit = (node: ts.Node) => {
    if (isHeuristic(node)) {
      found.push({
        line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1,
        text: node.getText().split("\n")[0] ?? "",
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};
