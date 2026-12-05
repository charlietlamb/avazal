const secretShapes: readonly RegExp[] = [
  /\bgh[pousr]_[A-Za-z0-9]{20,}/gu,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/gu,
  /\bsk-[A-Za-z0-9_-]{20,}/gu,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/gu,
  /\bAKIA[0-9A-Z]{16}\b/gu,
  /-----BEGIN [A-Z ]*-----[\s\S]*?(?:-----END [A-Z ]*-----|$)/gu,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/giu,
  /\b(?:[0-9a-f]{32}|[0-9a-f]{41,})\b/gu,
];

const emailShape = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu;
const tokenShape = /[A-Za-z0-9+_-]{32,}/gu;
const lower = /[a-z]/u;
const upper = /[A-Z]/u;
const digit = /\d/u;
const isKeyLike = (token: string) =>
  lower.test(token) && upper.test(token) && digit.test(token);

export const createRedactor = () => {
  const counter = { count: 0 };
  const replace = (marker: string) => () => {
    counter.count += 1;
    return marker;
  };
  const redact = (value: string) => {
    const bare = secretShapes.reduce(
      (text, shape) => text.replace(shape, replace("[redacted]")),
      value
    );
    return bare
      .replace(emailShape, (email) =>
        email.endsWith("noreply.github.com") ? email : replace("[email]")()
      )
      .replace(tokenShape, (token) =>
        isKeyLike(token) ? replace("[redacted]")() : token
      );
  };
  return { redact, count: () => counter.count };
};
