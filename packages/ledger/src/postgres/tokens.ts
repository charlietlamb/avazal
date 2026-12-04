import { createHmac } from "node:crypto";

const words = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];

export const blindTerms = (secret: string, org: string, text: string) =>
  [...new Set(words(text))].map((word) =>
    createHmac("sha256", secret)
      .update(JSON.stringify([org, word]))
      .digest("hex")
  );
