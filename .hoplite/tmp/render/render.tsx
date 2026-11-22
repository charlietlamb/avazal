import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const [input, output, exportName = "default"] = process.argv.slice(2);
const Board = (await import(resolve(input)))[exportName];
const body = renderToStaticMarkup(createElement(Board));
writeFileSync(
  output,
  `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}</style></head><body>${body}</body></html>`,
);
