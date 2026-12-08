import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Chunk, Effect, Option, Schema, Stream } from "effect";
import type {
  Framed,
  Harness,
  Requester,
  SessionHarnessClient,
} from "../harness";
import { vendorSetting } from "../harness-config";
import {
  type HarnessError,
  harnessError,
  startNotAccepted,
  unlessHidden,
} from "../harness-error";
import { imageBytes } from "../image-blob";
import { type Captain, CaptainStatus } from "../schema/harness";
import { RunQuestionId } from "../schema/harness-event";
import type { RunImage } from "../schema/image";
import { sseFrames } from "../sse-frames";
import { bearer, type VendorHttp, vendorHttp } from "../vendor-http";
import { captainAvatar } from "./capy-avatar";
import { capyDecoder } from "./capy-events";
import {
  CapyCaptains,
  CapyMessages,
  CapyProjects,
  CapyThread,
  CapyThreadPage,
  CapyUploads,
  CapyUsers,
} from "./capy-frames";

const SILENCE = "45 seconds";
const PAGE = 50;
const RECENT = 50;
const PROJECTS_AT_ONCE = 4;

const CREATE_REFUSALS: ReadonlySet<number> = new Set([
  400, 401, 403, 404, 422, 429,
]);

const classifyCreateError = (error: HarnessError) =>
  (error.status !== undefined && CREATE_REFUSALS.has(error.status)) ||
  (error.status === 409 && error.providerTag === "capy/CrewRefused")
    ? startNotAccepted(error)
    : error;

const isCaptainStatus = Schema.is(CaptainStatus);

const memberOf = (api: VendorHttp, requester: Requester) =>
  api.json(HttpClientRequest.get("/users"), CapyUsers).pipe(
    Effect.flatMap(({ items }) =>
      Option.match(
        Option.fromNullable(
          items.find(
            (user) => user.email.toLowerCase() === requester.email.toLowerCase()
          )
        ),
        {
          onNone: () =>
            Effect.fail(
              harnessError(
                "rejected",
                `No Capy member uses ${requester.email}, so the thread cannot be private to you.`
              )
            ),
          onSome: (user) => Effect.succeed(user.id),
        }
      )
    )
  );

const threadPath = (threadId: string) =>
  `/threads/${encodeURIComponent(threadId)}`;

const askOf = (thread: CapyThread): readonly Framed[] =>
  Option.fromNullable(thread.ask).pipe(
    Option.filter((ask) => ask.kind === "conversation" && ask.text !== null),
    Option.match({
      onNone: () => [],
      onSome: (ask) => [
        {
          event: {
            _tag: "Asked" as const,
            questionId: RunQuestionId.make(ask.key),
            text: ask.text ?? "",
            options: [],
          },
          key: `q:${ask.key}`,
          cursor: Option.none(),
        },
      ],
    })
  );

const usageOf = (thread: CapyThread): readonly Framed[] => {
  const credits = thread.usage?.totalCredits;
  const costUsd =
    typeof credits === "number" && Number.isFinite(credits) ? credits : null;
  const model = thread.lastModelId ?? null;
  return model === null && costUsd === null
    ? []
    : [
        {
          event: { _tag: "Usage", model, costUsd },
          key: `usage:${model}:${costUsd}`,
          cursor: Option.none(),
        },
      ];
};

const threadFrames = (api: VendorHttp, threadId: string, asking: boolean) =>
  api.json(HttpClientRequest.get(threadPath(threadId)), CapyThread).pipe(
    Effect.map((thread) => [
      ...(asking ? askOf(thread) : []),
      ...usageOf(thread),
    ]),
    Effect.orElseSucceed(() => [])
  );

const uploadImages = (
  api: VendorHttp,
  http: HttpClient.HttpClient,
  images: readonly RunImage[]
) =>
  Effect.gen(function* () {
    if (images.length === 0) {
      return [];
    }
    const bytes = images.map(imageBytes);
    const { targets } = yield* api.json(
      HttpClientRequest.post("/files").pipe(
        HttpClientRequest.bodyUnsafeJson({
          files: images.map((image, index) => ({
            name: image.name,
            mediaType: image.mimeType,
            sizeBytes: bytes[index]?.length ?? 0,
          })),
        })
      ),
      CapyUploads
    );
    return yield* Effect.forEach(targets, (target, index) =>
      http
        .execute(
          HttpClientRequest.put(target.url).pipe(
            HttpClientRequest.bodyUint8Array(
              bytes[index] ?? new Uint8Array(),
              images[index]?.mimeType
            )
          )
        )
        .pipe(
          Effect.filterOrFail((response) => response.status < 300),
          Effect.mapError(() =>
            harnessError("unavailable", "Capy image upload failed")
          ),
          Effect.scoped,
          Effect.as({
            fileId: target.fileId,
            name: images[index]?.name ?? "image",
          })
        )
    );
  });

const capyClient = (
  api: VendorHttp,
  http: HttpClient.HttpClient
): SessionHarnessClient => {
  const start: SessionHarnessClient["start"] = Effect.fn("Capy.start")(
    function* (input) {
      if (input.targetId === null) {
        return yield* harnessError("rejected", "Pick a Capy project.");
      }
      const authorId = yield* memberOf(api, input.requester).pipe(
        Effect.mapError(startNotAccepted)
      );
      const files = yield* uploadImages(api, http, input.images).pipe(
        Effect.mapError(startNotAccepted)
      );
      const crew = input.captainId !== null;
      const created = yield* api
        .json(
          HttpClientRequest.post("/threads").pipe(
            HttpClientRequest.bodyUnsafeJson({
              requestId: input.requestId,
              projectId: input.targetId,
              title: input.title,
              message: input.prompt,
              authorId,
              captainId: input.captainId ?? undefined,
              visibility: crew ? undefined : "private",
              environmentVariables: Object.entries(input.secrets).map(
                ([name, value]) => ({ name, value })
              ),
            })
          ),
          CapyThread
        )
        .pipe(Effect.mapError(classifyCreateError));
      const thread = yield* api.json(
        HttpClientRequest.get(threadPath(created.id)),
        CapyThread
      );
      if (
        thread.authorId !== authorId ||
        (!crew && thread.visibility !== "private")
      ) {
        yield* api.send(
          HttpClientRequest.post(`${threadPath(thread.id)}/archive`)
        );
        return yield* harnessError(
          "rejected",
          "Capy did not keep the thread private, so it was archived."
        );
      }
      if (files.length > 0) {
        const opening = yield* api.json(
          HttpClientRequest.get(`${threadPath(thread.id)}/messages`).pipe(
            HttpClientRequest.setUrlParam("limit", "1")
          ),
          CapyMessages
        );
        yield* api.send(
          HttpClientRequest.post(`${threadPath(thread.id)}/message`).pipe(
            HttpClientRequest.bodyUnsafeJson({
              text: input.prompt,
              files,
              editOf: opening.items.find((item) => item.source === "user")?.id,
            })
          )
        );
      }
      return { id: thread.id, url: null };
    }
  );

  const projects = api.json(HttpClientRequest.get("/projects"), CapyProjects);

  const captainPage = (cursor: string | null) =>
    api
      .json(
        HttpClientRequest.get("/captains").pipe(
          HttpClientRequest.setUrlParams({
            limit: PAGE,
            ...(cursor === null ? {} : { cursor }),
          })
        ),
        CapyCaptains
      )
      .pipe(
        Effect.map(
          ({ items, cursor: next }) =>
            [Chunk.fromIterable(items), Option.fromNullable(next)] as const
        )
      );

  const allCaptains = Stream.runCollect(
    Stream.paginateChunkEffect(null as string | null, captainPage)
  ).pipe(Effect.map(Chunk.toReadonlyArray));

  const captains = Effect.fn("Capy.captains")(function* (targetId: string) {
    return (yield* allCaptains).flatMap((captain): readonly Captain[] =>
      captain.projectId === targetId &&
      !captain.archived &&
      isCaptainStatus(captain.status)
        ? [
            {
              id: captain.id,
              name: captain.name,
              avatar: captainAvatar(captain.avatar),
              crew: captain.crewCount,
              status: captain.status,
            },
          ]
        : []
    );
  });

  const recent = Effect.fn("Capy.recent")(function* (requester: Requester) {
    const [authorId, captainIds, { items: owned }] = yield* Effect.all(
      [
        memberOf(api, requester),
        allCaptains.pipe(
          Effect.map((found) => new Set(found.map(({ id }) => id))),
          Effect.orElseSucceed(() => new Set<string>())
        ),
        projects,
      ],
      { concurrency: "unbounded" }
    );
    const pages = yield* Effect.forEach(
      owned,
      ({ id }) =>
        api
          .json(
            HttpClientRequest.get("/threads").pipe(
              HttpClientRequest.setUrlParams({ projectId: id, limit: PAGE })
            ),
            CapyThreadPage
          )
          .pipe(
            Effect.map(({ items }) =>
              items.map((thread) => ({ ...thread, projectId: id }))
            )
          ),
      { concurrency: PROJECTS_AT_ONCE }
    );
    const mine = pages
      .flat()
      .filter(
        (thread) => thread.authorId === authorId && !captainIds.has(thread.id)
      )
      .toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map((thread) => ({
        id: thread.id,
        url: null,
        title: thread.title ?? "Capy thread",
        targetId: thread.projectId,
        activeAt: thread.updatedAt,
        archived: thread.archived,
      }));
    return [
      ...mine.filter(({ archived }) => !archived).slice(0, RECENT),
      ...mine.filter(({ archived }) => archived),
    ];
  });

  return {
    probe: projects.pipe(
      Effect.map(({ items }) => ({
        principal: "Capy API key",
        targets: items.map(({ id, name }) => ({ id, label: name })),
      }))
    ),
    recent,
    captains,
    start,
    find: (threadId) =>
      unlessHidden(
        api.json(HttpClientRequest.get(threadPath(threadId)), CapyThread)
      ).pipe(
        Effect.map(Option.map((thread) => ({ id: thread.id, url: null })))
      ),
    events: (threadId, cursor) =>
      sseFrames(api, {
        cursor,
        silence: SILENCE,
        decode: capyDecoder,
        request: (after) =>
          HttpClientRequest.get(`${threadPath(threadId)}/stream`).pipe(
            HttpClientRequest.setHeader("accept", "text/event-stream"),
            HttpClientRequest.setUrlParam("until", "run"),
            Option.match(after, {
              onNone: () => (request) => request,
              onSome: (id) => HttpClientRequest.setHeader("last-event-id", id),
            })
          ),
      }).pipe(
        Stream.flatMap((framed) =>
          framed.event?._tag === "StateChanged" &&
          framed.event.state !== "working"
            ? Stream.concat(
                Stream.make(framed),
                Stream.fromIterableEffect(
                  threadFrames(
                    api,
                    threadId,
                    framed.event.state === "needs_input"
                  )
                )
              )
            : Stream.make(framed)
        )
      ),
    send: (threadId, message) =>
      api.send(
        HttpClientRequest.post(`${threadPath(threadId)}/message`).pipe(
          HttpClientRequest.bodyUnsafeJson({
            text: message.text,
            delivery: message.delivery,
          })
        )
      ),
    cancel: (threadId) =>
      api.send(HttpClientRequest.post(`${threadPath(threadId)}/interrupt`)),
  };
};

export const capy: Harness = {
  id: "capy",
  http: (token) =>
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient;
      return capyClient(
        vendorHttp(http, {
          vendor: "Capy",
          baseUrl: yield* vendorSetting(
            "CAPY_API_URL",
            "https://api.capy.ai/api/v1"
          ),
          token,
          authorize: bearer,
        }),
        http
      );
    }),
};
