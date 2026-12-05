import { Either } from "effect";

export const parseApiOrigin = (input: string) => {
  const url = URL.parse(input);
  if (url === null || url.protocol !== "https:") {
    return Either.left(
      `API origin must be an absolute https URL such as https://ledger.example.com, got "${input}"`
    );
  }
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") {
    return Either.left(
      `API origin must be a bare origin with no path, query or hash, got "${input}"`
    );
  }
  return Either.right(new URL(url.origin));
};
