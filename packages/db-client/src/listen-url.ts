import { Redacted } from "effect";

const POOLER_HOST = /-pooler\./;

export const listenUrl = (url: Redacted.Redacted<string>) =>
  Redacted.make(Redacted.value(url).replace(POOLER_HOST, "."));
