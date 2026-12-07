import { Array as Arr, Option, Schema } from "effect";
import type { RawDelivery } from "../../../intake/schemes/scheme";
import {
  IGNORED_DOMAINS,
  SECOND_LEVEL_LABELS,
  SENDER_AGENTS,
  SENDER_HEADERS,
} from "./sender-signals";

const MAX_NODES = 500;
const URL_IN_TEXT = /https?:\/\/[^\s"'<>()]+/;
const NUMERIC_HOST = /^[\d.]+$/;

const decoder = new TextDecoder();
const parseJson = Schema.decodeUnknownOption(Schema.parseJson());

const registrable = (hostname: string) => {
  const labels = hostname.toLowerCase().split(".").filter(Boolean);
  const [top = "", second = ""] = labels.slice(-2).reverse();
  const take =
    labels.length > 2 && top.length === 2 && SECOND_LEVEL_LABELS.has(second)
      ? 3
      : 2;
  return labels.slice(-take).join(".");
};

const domainOfUrl = (text: string): Option.Option<string> =>
  Option.liftPredicate(text, (value) => URL.canParse(value)).pipe(
    Option.map((value) => new URL(value)),
    Option.filter(
      ({ protocol, hostname }) =>
        (protocol === "https:" || protocol === "http:") &&
        hostname.includes(".") &&
        !NUMERIC_HOST.test(hostname) &&
        !hostname.startsWith("[")
    ),
    Option.map(({ hostname }) => registrable(hostname)),
    Option.filter((domain) => !IGNORED_DOMAINS.has(domain))
  );

const byHeader = ({ headers }: RawDelivery) =>
  Arr.findFirst(Object.keys(headers), (name) => name in SENDER_HEADERS).pipe(
    Option.flatMap((name) => Option.fromNullable(SENDER_HEADERS[name]))
  );

const byUserAgent = ({ headers }: RawDelivery) =>
  Option.fromNullable(headers["user-agent"]).pipe(
    Option.flatMap((agent) =>
      Arr.findFirst(SENDER_AGENTS, ([token]) =>
        agent.toLowerCase().includes(token)
      ).pipe(
        Option.map(([, domain]) => domain),
        Option.orElse(() =>
          Option.fromNullable(URL_IN_TEXT.exec(agent)?.[0]).pipe(
            Option.flatMap(domainOfUrl)
          )
        )
      )
    )
  );

const stringsOf = (root: unknown) => {
  const queue: unknown[] = [root];
  const found: string[] = [];
  for (let index = 0; index < queue.length && index < MAX_NODES; index++) {
    const node = queue[index];
    if (typeof node === "string") {
      found.push(node);
    } else if (node !== null && typeof node === "object") {
      queue.push(...Object.values(node));
    }
  }
  return found;
};

const byPayload = ({ body }: RawDelivery) =>
  parseJson(decoder.decode(body)).pipe(
    Option.flatMap((json) =>
      Arr.findFirst(stringsOf(json), (text) =>
        text.startsWith("http") ? domainOfUrl(text) : Option.none()
      )
    )
  );

export const senderDomain = (delivery: RawDelivery): Option.Option<string> =>
  byHeader(delivery).pipe(
    Option.orElse(() => byUserAgent(delivery)),
    Option.orElse(() => byPayload(delivery))
  );
