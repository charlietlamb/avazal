export const REGENERATE = "bun run docs:generate";

export const GENERATED = `{/* Generated from code by \`${REGENERATE}\`. Do not edit by hand. */}`;

export const code = (text: string) => `\`${text}\``;

const row = (cells: readonly string[]) => `| ${cells.join(" | ")} |`;

export const table = (
  head: readonly string[],
  rows: readonly (readonly string[])[]
) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");

export const fence = (language: string, text: string, title = "") =>
  [`\`\`\`${[language, title].filter(Boolean).join(" ")}`, text, "```"].join(
    "\n"
  );

export const listOf = (items: readonly string[]) =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;

export const codeGroup = (blocks: readonly string[]) =>
  ["<CodeGroup>", ...blocks, "</CodeGroup>"].join("\n");

export const snippet = (...parts: readonly string[]) =>
  `${[GENERATED, ...parts].join("\n\n")}\n`;
