import type { JudgeShape } from "../../src/links/link-prompt";
import type { LinkerOptions } from "../../src/links/linker";
import type { LinkPolicyShape } from "../../src/links/policy";

export interface Variant {
  readonly fit: boolean;
  readonly linker: Omit<LinkerOptions, "members">;
  readonly policy: Partial<LinkPolicyShape>;
  readonly semantic: boolean;
}

const flags = new Set([
  "baseline",
  "semantic",
  "rich",
  "choice",
  "choice1",
  "fit",
  "manifest",
  "judgeall",
  "scope",
]);

const questions: Partial<Record<string, JudgeShape["question"]>> = {
  choice: "choice-both",
  choice1: "choice",
};

export const variantNamed = (name: string): Variant => {
  const parts = new Set(name.split("+"));
  const unknown = [...parts].filter((part) => !flags.has(part));
  if (unknown.length > 0) {
    throw new Error(`unknown variant flags ${unknown.join(", ")}`);
  }
  const question =
    [...parts].map((part) => questions[part]).find(Boolean) ?? "pairwise";
  return {
    fit: parts.has("fit"),
    semantic: parts.has("semantic"),
    policy: parts.has("judgeall") ? { abstainBelow: 0 } : {},
    linker: {
      ...(parts.has("judgeall") ? { stacker: [0, 1, 0] as const } : {}),
      ablate: {
        semantic: !parts.has("semantic"),
        manifest: !parts.has("manifest"),
      },
      judgeShape: {
        context: parts.has("rich") ? "rich" : "lean",
        question,
        scope: parts.has("scope"),
      },
    },
  };
};
