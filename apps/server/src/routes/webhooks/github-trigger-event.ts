import { githubEventOf } from "@avazal/ambient/domain/triggers/github-event";
import { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import { Option, Schema } from "effect";

const parsePayload = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Unknown)
);
const encodeEvent = Schema.encodeSync(GithubEvent);

export const githubTriggerEvent = (
  headers: Readonly<Record<string, string>>,
  body: Uint8Array,
  deliveryId: string,
  appSlug: Option.Option<string>
) =>
  Option.map(
    Option.flatMap(parsePayload(new TextDecoder().decode(body)), (payload) =>
      githubEventOf(headers["x-github-event"] ?? "", payload, {
        deliveryId,
        ownLogin: Option.map(appSlug, (slug) => `${slug}[bot]`),
      })
    ),
    encodeEvent
  );
