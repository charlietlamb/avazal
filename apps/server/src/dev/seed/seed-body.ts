import { toBody } from "@avazal/gmail/messages";
import { Message } from "@avazal/gmail/wire";
import { Schema } from "effect";
import type { SeedMessage } from "./seed-case";

export interface SeedBody {
  readonly html: string | null;
  readonly snippet: string;
  readonly text: string;
}

const SNIPPET_CHARS = 200;
const WHITESPACE = /\s+/g;

const snippetOf = (text: string) =>
  text.replace(WHITESPACE, " ").trim().slice(0, SNIPPET_CHARS);

const decodeMessage = Schema.decodeUnknownSync(Message);

export const seedBody = (message: SeedMessage): SeedBody => {
  if (message.mime === undefined) {
    return { text: message.text, html: null, snippet: snippetOf(message.text) };
  }
  const wire = decodeMessage({
    id: "seed",
    threadId: "seed",
    internalDate: "0",
    snippet: message.mime.snippet,
    payload: message.mime.payload,
  });
  const body = toBody(wire);
  return {
    text: body.text,
    html: body.html ?? null,
    snippet: wire.snippet,
  };
};
