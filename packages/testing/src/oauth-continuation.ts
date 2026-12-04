import { createHmac } from "node:crypto";

const order = (a: string, b: string) => (a < b ? -1 : Number(a > b));

export const resignContinuation = (
  query: string,
  secret: string,
  changes: Readonly<Record<string, string>> = {}
) => {
  const params = new URLSearchParams(query);
  for (const [name, value] of Object.entries(changes)) {
    params.set(name, value);
  }
  params.delete("sig");
  const canonical = new URLSearchParams(
    [...params].sort(([a, x], [b, y]) => order(a, b) || order(x, y))
  );
  params.set(
    "sig",
    createHmac("sha256", secret).update(canonical.toString()).digest("base64")
  );
  return params.toString();
};
