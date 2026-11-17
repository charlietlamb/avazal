import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Effect, Option, Redacted, Schema } from "effect";
import type { Harness, HarnessClient } from "../harness";
import { vendorSetting } from "../harness-config";
import { type HarnessError, unlessHidden } from "../harness-error";
import { imageBlob } from "../image-blob";
import { polled } from "../polled";
import { type VendorHttp, vendorHttp } from "../vendor-http";
import {
  DevinMessages,
  DevinSession,
  isDevinQuiet,
  messageEvent,
  sessionEvents,
} from "./devin-events";

const POLL = { every: "10 seconds", max: "2 minutes" } as const;

const DevinSelf = Schema.Struct({
  org_id: Schema.String,
  service_user_name: Schema.optional(Schema.String),
});

const DevinRepositories = Schema.Struct({
  items: Schema.Array(Schema.Struct({ repo_path: Schema.String })),
});

const DevinAttachment = Schema.Struct({ url: Schema.String });

const devinSessionId = (id: string) =>
  id.startsWith("devin-") ? id : `devin-${id}`;

const devinClient = (
  api: VendorHttp,
  orgPath: Effect.Effect<string, HarnessError>
): HarnessClient => {
  const sessionPath = (sessionId: string) =>
    Effect.map(
      orgPath,
      (org) => `${org}/sessions/${devinSessionId(sessionId)}`
    );

  const poll = (sessionId: string) => (after: Option.Option<string>) =>
    Effect.gen(function* () {
      const path = yield* sessionPath(sessionId);
      const session = yield* api.json(
        HttpClientRequest.get(path),
        DevinSession
      );
      const page = yield* api.json(
        HttpClientRequest.get(`${path}/messages`).pipe(
          HttpClientRequest.setUrlParams({
            first: "100",
            ...Option.match(after, {
              onNone: () => ({}),
              onSome: (cursor) => ({ after: cursor }),
            }),
          })
        ),
        DevinMessages
      );
      const next = Option.orElse(
        Option.fromNullable(page.end_cursor),
        () => after
      );
      return {
        items: [
          ...page.items.map(messageEvent),
          { event: null, key: null, cursor: next },
          ...sessionEvents(session),
        ],
        next,
        final: isDevinQuiet(session) && page.has_next_page !== true,
      };
    });

  return {
    probe: Effect.gen(function* () {
      const self = yield* api.json(HttpClientRequest.get("/self"), DevinSelf);
      const repositories = yield* api.json(
        HttpClientRequest.get(
          `/organizations/${self.org_id}/repositories`
        ).pipe(HttpClientRequest.setUrlParam("first", "100")),
        DevinRepositories
      );
      return {
        principal: self.service_user_name ?? self.org_id,
        targets: repositories.items.map(({ repo_path }) => ({
          id: repo_path,
          label: repo_path,
        })),
      };
    }),
    start: Effect.fn("Devin.start")(function* (input) {
      const org = yield* orgPath;
      const attachments = yield* Effect.forEach(input.images, (image) => {
        const form = new FormData();
        form.append("file", imageBlob(image), image.name);
        return api.json(
          HttpClientRequest.post(`${org}/attachments`).pipe(
            HttpClientRequest.bodyFormData(form)
          ),
          DevinAttachment
        );
      });
      const session = yield* api.json(
        HttpClientRequest.post(`${org}/sessions`).pipe(
          HttpClientRequest.bodyUnsafeJson({
            prompt: input.prompt,
            attachment_urls: attachments.map(({ url }) => url),
            title: input.title,
            repos: input.targetId === null ? [] : [input.targetId],
            tags: ["avazal"],
            session_secrets: Object.entries(input.secrets).map(
              ([key, value]) => ({ key, value, sensitive: true })
            ),
          })
        ),
        DevinSession
      );
      return { id: devinSessionId(session.session_id), url: session.url };
    }),
    find: (sessionId) =>
      Effect.flatMap(sessionPath(sessionId), (path) =>
        unlessHidden(api.json(HttpClientRequest.get(path), DevinSession))
      ).pipe(
        Effect.map(
          Option.map((session) => ({
            id: devinSessionId(session.session_id),
            url: session.url,
          }))
        )
      ),
    events: (sessionId, cursor) => polled(cursor, poll(sessionId), POLL),
    send: (sessionId, message) =>
      Effect.flatMap(sessionPath(sessionId), (path) =>
        api.send(
          HttpClientRequest.post(`${path}/messages`).pipe(
            HttpClientRequest.bodyUnsafeJson({ message: message.text })
          )
        )
      ),
    cancel: (sessionId) =>
      Effect.flatMap(sessionPath(sessionId), (path) =>
        api.send(HttpClientRequest.del(path))
      ),
  };
};

export const devin: Harness = {
  id: "devin",
  connect: (key) =>
    Effect.gen(function* () {
      const api = vendorHttp(yield* HttpClient.HttpClient, {
        vendor: "Devin",
        baseUrl: yield* vendorSetting(
          "DEVIN_API_URL",
          "https://api.devin.ai/v3"
        ),
        headers: { authorization: `Bearer ${Redacted.value(key)}` },
      });
      const orgPath = yield* Effect.cached(
        api
          .json(HttpClientRequest.get("/self"), DevinSelf)
          .pipe(Effect.map(({ org_id }) => `/organizations/${org_id}`))
      );
      return devinClient(api, orgPath);
    }),
};
