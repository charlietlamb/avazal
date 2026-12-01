import { PublicApi } from "@avazal/schema/public/public-api";
import type { SEARCH_TYPES } from "@avazal/schema/public/search";
import { refKey } from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import { MAX_SEARCH_RESULTS } from "@avazal/schema/refs/refs-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegateWith } from "../delegate";
import { paginateRanked } from "../page";
import { githubResult, matchesQuery } from "../search/github";

type SearchType = (typeof SEARCH_TYPES)[number];

const TYPE_OF: Readonly<Record<ObjectSummary["_tag"], SearchType>> = {
  MailThread: "mail_thread",
  CalendarEvent: "calendar_event",
  Document: "document",
  Conversation: "conversation",
  List: "list",
  File: "file",
  Person: "person",
  Run: "run",
  Artifact: "artifact",
  LinearIssue: "linear_issue",
};

const GITHUB_TYPES: readonly SearchType[] = ["branch", "pull_request"];

export const PublicSearchLive = HttpApiBuilder.group(
  PublicApi,
  "search",
  (handlers) =>
    handlers
      .handle("query", ({ payload: { q, types, ...page } }) => {
        const wants = (type: SearchType) => types?.includes(type) ?? true;
        const wantsGithub =
          types?.some((type) => GITHUB_TYPES.includes(type)) ?? false;
        return paginateRanked("search.query", { q, types, ...page }, (api) =>
          Effect.zipWith(
            api.refs.search({ urlParams: { q, limit: MAX_SEARCH_RESULTS } }),
            wantsGithub
              ? Effect.map(api.githubWork.candidates(), (candidates) =>
                  candidates
                    .map(githubResult)
                    .filter(matchesQuery(q))
                    .filter((result) => wants(result.kind))
                )
              : Effect.succeed([]),
            (found, github) => [
              ...found.filter((summary) => wants(TYPE_OF[summary._tag])),
              ...github,
            ]
          )
        );
      })
      .handle("resolve", ({ payload }) =>
        delegateWith(
          (api) => api.refs.resolve({ payload }),
          (found) => ({
            links: payload.urls.map((url) => {
              const ref = parseRef(url);
              return {
                url,
                object: ref === null ? null : (found[refKey(ref)] ?? null),
              };
            }),
          })
        )
      )
);
