import { existsSync, readFileSync } from "node:fs";

const SEPARATOR = / › /g;
const SPECIAL = /[.*+?^${}()|[\]\\]/g;
const ENTRY = / › (.*)/s;
const quarantineOnly = process.env.E2E_QUARANTINE === "only";
const realSlack = Boolean(process.env.E2E_REAL_SLACK);

const escapeRegex = (value: string) => value.replace(SPECIAL, "\\$&");

const listed = (file: string | undefined) =>
  file === undefined || !existsSync(file)
    ? []
    : readFileSync(file, "utf8")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line !== "" && !line.startsWith("#"))
        .map((line) => {
          const [spec = "", title = ""] = line.split(ENTRY);
          return `${escapeRegex(spec)}.* ${escapeRegex(title.replace(SEPARATOR, " "))}(?!\\S)`;
        });

export const tagFilter = (
  platformOnly: readonly string[] = [],
  quarantineFile?: string
) => {
  const quarantined = ["@quarantine", ...listed(quarantineFile)];
  if (quarantineOnly) {
    return {
      grep: new RegExp(quarantined.join("|")),
      retries: 2,
      failOnFlakyTests: false,
    };
  }
  const excluded = [
    ...quarantined,
    ...(realSlack ? [] : ["@real-slack"]),
    ...platformOnly,
  ];
  return {
    grepInvert: new RegExp(excluded.join("|")),
    retries: process.env.CI ? 1 : 0,
    failOnFlakyTests: Boolean(process.env.CI),
  };
};
