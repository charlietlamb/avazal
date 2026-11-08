import type {
  Acknowledgement,
  SendBlock,
  SendVerdict,
  SendWarning,
} from "@avazal/schema/mail/sending/deliverability";

export interface SendIssue {
  readonly id: string;
  readonly message: string;
}

export type VerdictCheck =
  | { readonly kind: "clear" }
  | { readonly kind: "refused"; readonly message: string }
  | {
      readonly kind: "confirm";
      readonly blocks: readonly SendBlock[];
      readonly warnings: readonly SendWarning[];
    };

export const verdictCheck = (verdict: SendVerdict): VerdictCheck => {
  const hard = verdict.blocks.find((block) => !block.overridable);
  if (hard !== undefined) {
    return { kind: "refused", message: hard.message };
  }
  if (verdict.blocks.length > 0) {
    return {
      kind: "confirm",
      blocks: verdict.blocks,
      warnings: verdict.warnings,
    };
  }
  return { kind: "clear" };
};

export const acknowledgementsOf = (
  blocks: readonly SendBlock[],
  warnings: readonly SendWarning[]
): readonly Acknowledgement[] => [
  ...blocks.map((block) => block.id),
  ...warnings.map((warning) => warning.id),
];

export const confirmDescription = (
  blocks: readonly SendBlock[],
  warnings: readonly SendWarning[]
) => [...blocks, ...warnings].map((issue) => issue.message).join(" ");
