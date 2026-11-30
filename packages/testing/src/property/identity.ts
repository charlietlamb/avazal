import { FastCheck } from "effect";

export const EMAIL_DOMAINS = [
  "acme.test",
  "ACME.TEST",
  "bücher.example",
  "xn--bcher-kva.example",
  "exämple.co.uk",
  "sub.domain.acme.test",
] as const;

const localPart = FastCheck.stringMatching(
  /^[A-Za-z0-9][A-Za-z0-9._%-]{0,19}$/
);

const plusTag = FastCheck.option(
  FastCheck.stringMatching(/^[A-Za-z0-9._-]{1,12}$/),
  { nil: undefined }
);

export const email = FastCheck.tuple(
  localPart,
  plusTag,
  FastCheck.constantFrom(...EMAIL_DOMAINS)
).map(
  ([local, tag, domain]) =>
    `${local}${tag === undefined ? "" : `+${tag}`}@${domain}`
);

export const paddedEmail = FastCheck.tuple(
  email,
  FastCheck.constantFrom("", " ", "\t", "  ")
).map(([address, padding]) => `${padding}${address}${padding}`);

export const forgedId = (prefix: string) =>
  FastCheck.oneof(
    FastCheck.constantFrom(
      "",
      prefix,
      `${prefix}_`,
      `${prefix}_..`,
      `${prefix}_%00`,
      `${prefix}_' OR 1=1 --`,
      `${prefix}_${"x".repeat(600)}`
    ),
    FastCheck.string({ maxLength: 40 }).map((tail) => `${prefix}_${tail}`)
  );
