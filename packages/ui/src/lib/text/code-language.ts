import { scopedLines } from "@avazal/ui/lib/text/code-scopes";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import kotlin from "highlight.js/lib/languages/kotlin";
import php from "highlight.js/lib/languages/php";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import swift from "highlight.js/lib/languages/swift";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

const LANGUAGES = {
  bash,
  c,
  cpp,
  csharp,
  css,
  diff,
  go,
  java,
  javascript,
  json,
  kotlin,
  php,
  plaintext,
  python,
  ruby,
  rust,
  sql,
  swift,
  typescript,
  xml,
  yaml,
};

const MIN_RELEVANCE = 5;

const CODE_SYMBOL = /[{}()[\];=<>:"'`$#*/\\|&]/g;

const MIN_SYMBOL_SHARE = 0.035;

const looksLikeCode = (code: string) => {
  const characters = code.replace(/\s/g, "").length;
  const symbols = code.match(CODE_SYMBOL)?.length ?? 0;
  return characters > 0 && symbols / characters >= MIN_SYMBOL_SHARE;
};

for (const [name, language] of Object.entries(LANGUAGES)) {
  hljs.registerLanguage(name, language);
}
hljs.registerAliases("plain", { languageName: "plaintext" });

export const isSupportedLanguage = (name: string) =>
  hljs.getLanguage(name) !== undefined;

export const detectLanguage = (code: string): string | null => {
  if (!looksLikeCode(code)) {
    return null;
  }
  const { language, relevance } = hljs.highlightAuto(code);
  if (language === undefined || relevance < MIN_RELEVANCE) {
    return null;
  }
  return language;
};

export const codeToLines = (code: string, language: string) =>
  scopedLines(hljs.highlight(code, { language, ignoreIllegals: true }).value);
