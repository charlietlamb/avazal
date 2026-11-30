import { expect } from "bun:test";
import { linkTokenHash } from "@avazal/access/link-token";
import { accessGrant, chatAccount, chatFile } from "@avazal/db/schema";
import { JobQueue, JobQueueError, type JobQueueShape } from "@avazal/jobs";
import type { GrantId } from "@avazal/schema/access/ids";
import { type ExternalId, toExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Logger, LogLevel, Ref } from "effect";
import {
  CanvasSnapshots,
  CanvasSnapshotsLive,
  MAX_CANVAS_HTML,
} from "../../src/routes/shared/canvas-snapshots";
import { apiClient } from "../api-client";
import { ChatApiHarness } from "../chat/chat-read-harness";
import {
  joinedLaunch,
  leaks,
  partnerInstall,
  partnerOf,
  resolve,
  sharedWorkspace,
} from "./shared-pages-harness";

const BOARD_HTML =
  "<h1>Board pack</h1><h2>Plan</h2><p>Cut 10% &amp; hold</p><div data-section-style='7'><ul><li class='checked'><span>Tell board</span></li><li><span>Tell team</span></li></ul></div>";

const sentJobs = Effect.gen(function* () {
  const sent = yield* Ref.make<readonly string[]>([]);
  const queue: JobQueueShape = {
    consume: () => Effect.never,
    send: (envelope) => Ref.update(sent, (all) => [...all, envelope.body]),
    sendBatch: () => Effect.void,
  };
  return { sent, queue };
});

const withQueue = (queue: JobQueueShape) =>
  Effect.provide(
    CanvasSnapshotsLive.pipe(Layer.provide(Layer.succeed(JobQueue, queue)))
  );

const snapshots = Effect.flatMap(sentJobs, ({ sent, queue }) =>
  Effect.map(CanvasSnapshots.pipe(withQueue(queue)), (service) => ({
    service,
    sent,
  }))
);

const canvasWorkspace = (
  slug: string,
  { html = BOARD_HTML, reuse }: { html?: string; reuse?: string } = {}
) =>
  Effect.gen(function* () {
    const setup = yield* sharedWorkspace(slug);
    const owner = setup.memberId;
    const canvas =
      reuse ??
      (yield* setup.fake.surfaces.addCanvas({
        title: "Board pack",
        html,
        user: owner,
      }));
    yield* setup.fake.surfaces.addTab(setup.launch, {
      type: "canvas",
      fileId: canvas,
      label: "Board",
    });
    yield* setup.fake.shareFile(setup.fake.baseUrl, {
      channel: setup.launch,
      fileId: canvas,
      user: owner,
    });
    yield* setup.refresh(setup.launch);
    return { ...setup, canvas: toExternalId(canvas) };
  });

type CanvasSetup = Effect.Effect.Success<ReturnType<typeof canvasWorkspace>>;

const ownerUserId = (setup: CanvasSetup) =>
  Effect.promise(() =>
    setup.db
      .select({ userId: chatAccount.userId })
      .from(chatAccount)
      .where(
        and(
          eq(chatAccount.workspaceId, setup.workspaceId),
          eq(chatAccount.memberExternalId, setup.memberId)
        )
      )
  ).pipe(Effect.map(([account]) => account?.userId ?? null));

const linkGrant = (setup: CanvasSetup, token: string) =>
  Effect.gen(function* () {
    const id: GrantId = `grt_${token}`;
    const grantedBy = yield* ownerUserId(setup);
    expect(grantedBy).not.toBeNull();
    yield* Effect.promise(() =>
      setup.db.insert(accessGrant).values({
        id,
        organizationId: setup.organizationId,
        chatWorkspaceId: setup.workspaceId,
        chatFileId: setup.canvas,
        linkTokenHash: linkTokenHash(token),
        level: "view",
        grantedBy,
        createdAt: new Date(),
      })
    );
    return id;
  });

const revoke = (setup: CanvasSetup, id: GrantId) =>
  Effect.promise(() =>
    setup.db
      .update(accessGrant)
      .set({ revokedAt: new Date() })
      .where(eq(accessGrant.id, id))
  );

const storedSnapshot = (setup: CanvasSetup) =>
  Effect.promise(() =>
    setup.db
      .select({
        html: chatFile.canvasHtml,
        syncedAt: chatFile.canvasSyncedAt,
      })
      .from(chatFile)
      .where(
        and(
          eq(chatFile.workspaceId, setup.workspaceId),
          eq(chatFile.externalId, setup.canvas)
        )
      )
  );

const signedOut = apiClient({ jar: { header: () => "" } });

const slackCallsDuring = <A, E, R>(
  setup: CanvasSetup,
  effect: Effect.Effect<A, E, R>
) =>
  Effect.gen(function* () {
    const before = (yield* setup.fake.requests()).length;
    const result = yield* effect;
    const calls = (yield* setup.fake.requests()).slice(before);
    return { result, calls };
  });

const docId = (fileId: ExternalId) => `doc_${fileId}`;

const capturingLogs = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const lines: string[] = [];
    const result = yield* effect.pipe(
      Effect.provide(
        Logger.replace(
          Logger.defaultLogger,
          Logger.make(({ logLevel, message }) => {
            lines.push(
              `${logLevel.label} ${[message].flat().map(String).join(" ")}`
            );
          })
        )
      ),
      Logger.withMinimumLogLevel(LogLevel.All)
    );
    return { result, lines };
  });

it.live(ChatApiHarness, 240_000)("shared canvas snapshots", (it) => {
  it.effect(
    "a guest and a Link viewer read only the sealed snapshot, with zero Slack calls",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc01");
        const partner = yield* partnerOf(setup, "sc01connect");
        yield* linkGrant(setup, "sc01link");
        const { service } = yield* snapshots;
        yield* service.refresh(setup.workspaceId, setup.canvas);
        const anonymous = yield* signedOut;

        const { result, calls } = yield* slackCallsDuring(
          setup,
          Effect.all({
            guest: resolve(partner.call, docId(setup.canvas)),
            link: anonymous(
              `/v1/shared/objects/${docId(setup.canvas)}?link=sc01link`
            ),
          })
        );

        expect(calls).toEqual([]);
        expect(result.guest.body).toMatchObject({
          _tag: "Doc",
          viewer: { _tag: "Guest", teamName: "Mintlify" },
          title: "Board pack",
          blocks: [
            { _tag: "Heading", text: "Plan" },
            { _tag: "Paragraph", text: "Cut 10% & hold" },
            { _tag: "Check", text: "Tell board", checked: true },
            { _tag: "Check", text: "Tell team", checked: false },
          ],
        });
        expect(typeof result.guest.body.snapshotAt).toBe("string");
        expect(result.link.body).toMatchObject({
          _tag: "Doc",
          viewer: { _tag: "Link" },
          blocks: result.guest.body.blocks,
          snapshotAt: result.guest.body.snapshotAt,
        });
        const [stored] = yield* storedSnapshot(setup);
        expect(stored?.html).toBeInstanceOf(Uint8Array);
        expect(Buffer.from(stored?.html ?? []).includes("Tell board")).toBe(
          false
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a Slack Connect guest with their own install and writer still reads only the snapshot, with zero Slack calls",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc11");
        const partner = yield* partnerInstall(setup, "sc11connect");
        yield* linkGrant(setup, "sc11link");
        const { service } = yield* snapshots;
        yield* service.refresh(setup.workspaceId, setup.canvas);

        const { result, calls } = yield* slackCallsDuring(
          setup,
          resolve(partner.call, docId(setup.canvas))
        );

        expect(calls).toEqual([]);
        expect(result.body).toMatchObject({
          _tag: "Doc",
          viewer: { _tag: "Guest" },
        });
        expect(typeof result.body.snapshotAt).toBe("string");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a member with Slack connected reads the canvas live with only their own token",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc10");
        yield* joinedLaunch(setup, setup.memberId);

        const { result, calls } = yield* slackCallsDuring(
          setup,
          resolve(setup.call, docId(setup.canvas))
        );

        expect(result.body).toMatchObject({
          _tag: "Doc",
          viewer: { _tag: "Member" },
        });
        expect(result.body.blocks[0]).toEqual({
          _tag: "Heading",
          text: "Plan",
        });
        expect([...new Set(calls.map((call) => call.tokenUserId))]).toEqual([
          setup.memberId,
        ]);
        expect(yield* storedSnapshot(setup)).toEqual([
          { html: null, syncedAt: null },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the snapshot is fetched with the sharer's own token, never a viewer's",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc02");
        yield* partnerOf(setup, "sc02connect");
        const { service } = yield* snapshots;

        const { calls } = yield* slackCallsDuring(
          setup,
          service.refresh(setup.workspaceId, setup.canvas)
        );

        expect(calls.length).toBeGreaterThan(0);
        expect([...new Set(calls.map((call) => call.tokenUserId))]).toEqual([
          setup.memberId,
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "before a snapshot exists a guest gets the pending card, with no content and no Slack call",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc03");
        const partner = yield* partnerOf(setup, "sc03connect");

        const { result, calls } = yield* slackCallsDuring(
          setup,
          resolve(partner.call, docId(setup.canvas))
        );

        expect(calls).toEqual([]);
        expect(result.body).toMatchObject({ state: "pending", kind: "doc" });
        expect(leaks(result.body, "Tell board", "Cut 10%")).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a wrong or revoked link token gets the sign-in card, and revoking the last grant clears the sealed body",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc04");
        const grant = yield* linkGrant(setup, "sc04link");
        const { service } = yield* snapshots;
        yield* service.refresh(setup.workspaceId, setup.canvas);
        const anonymous = yield* signedOut;
        const path = `/v1/shared/objects/${docId(setup.canvas)}`;
        expect((yield* storedSnapshot(setup))[0]?.html).not.toBeNull();

        const wrong = yield* anonymous(`${path}?link=sc04guess`);
        yield* revoke(setup, grant);
        const revoked = yield* anonymous(`${path}?link=sc04link`);
        yield* service.refresh(setup.workspaceId, setup.canvas);

        for (const answer of [wrong, revoked]) {
          expect(answer.body).toMatchObject({ state: "sign_in", kind: "doc" });
          expect(leaks(answer.body, "Tell board", "Cut 10%")).toEqual([]);
        }
        expect(yield* storedSnapshot(setup)).toEqual([
          { html: null, syncedAt: null },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a sharer's edit while a grant is live queues a refresh, and the refreshed snapshot replaces the stale one",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc05");
        yield* linkGrant(setup, "sc05link");
        const { service, sent } = yield* snapshots;
        yield* service.refresh(setup.workspaceId, setup.canvas);
        const anonymous = yield* signedOut;
        const path = `/v1/shared/objects/${docId(setup.canvas)}?link=sc05link`;
        const stale = yield* anonymous(path);

        const file = yield* setup.fake.file(setup.canvas);
        if (file !== undefined) {
          file.bytes = new TextEncoder().encode(
            "<h1>Board pack</h1><p>Cut 20%</p>"
          ).buffer;
        }
        yield* service.changed({
          editorId: toExternalId(setup.memberId),
          organizationId: setup.organizationId,
          workspaceId: setup.workspaceId,
          fileId: setup.canvas,
        });
        expect(yield* Ref.get(sent)).toHaveLength(1);
        yield* service.refresh(setup.workspaceId, setup.canvas);
        yield* service.refresh(setup.workspaceId, setup.canvas);
        const fresh = yield* anonymous(path);

        expect(stale.body.blocks).toContainEqual({
          _tag: "Paragraph",
          text: "Cut 10% & hold",
        });
        expect(fresh.body.blocks).toEqual([
          { _tag: "Paragraph", text: "Cut 20%" },
        ]);
        expect(
          Date.parse(fresh.body.snapshotAt) >= Date.parse(stale.body.snapshotAt)
        ).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "an edit to a canvas with no grant and no snapshot queues nothing",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc06");
        const { service, sent } = yield* snapshots;

        yield* service.changed({
          editorId: toExternalId(setup.memberId),
          organizationId: setup.organizationId,
          workspaceId: setup.workspaceId,
          fileId: setup.canvas,
        });

        expect(yield* Ref.get(sent)).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the same canvas id in two orgs: each org's link token reads only its own org's snapshot",
    () =>
      Effect.gen(function* () {
        const ours = yield* canvasWorkspace("sc07");
        const theirs = yield* canvasWorkspace("sc07other", {
          reuse: ours.canvas,
        });
        yield* linkGrant(ours, "sc07ours");
        yield* linkGrant(theirs, "sc07theirs");
        const { service } = yield* snapshots;
        yield* service.refresh(theirs.workspaceId, theirs.canvas);
        const anonymous = yield* signedOut;
        const path = `/v1/shared/objects/${docId(ours.canvas)}`;

        const asTheirs = yield* anonymous(`${path}?link=sc07theirs`);
        const asOurs = yield* anonymous(`${path}?link=sc07ours`);

        expect(theirs.canvas).toBe(ours.canvas);
        expect(theirs.organizationId).not.toBe(ours.organizationId);
        expect(asTheirs.body).toMatchObject({
          _tag: "Doc",
          workspaceId: theirs.workspaceId,
        });
        expect(asOurs.body).toMatchObject({ state: "pending", kind: "doc" });
        expect(leaks(asOurs.body, "Tell board", "Cut 10%")).toEqual([]);
        expect(yield* storedSnapshot(ours)).toEqual([
          { html: null, syncedAt: null },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "an enqueue that keeps failing is retried, then logged at ERROR; one that recovers is sent once",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc09");
        const flaky = (failures: number) =>
          Effect.gen(function* () {
            const attempts = yield* Ref.make(0);
            const queue: JobQueueShape = {
              consume: () => Effect.never,
              send: () =>
                Effect.flatMap(
                  Ref.updateAndGet(attempts, (count) => count + 1),
                  (count) =>
                    count <= failures
                      ? Effect.fail(
                          new JobQueueError({
                            reason: "send failed",
                            cause: {},
                          })
                        )
                      : Effect.void
                ),
              sendBatch: () => Effect.void,
            };
            const { lines } = yield* capturingLogs(
              CanvasSnapshots.pipe(
                Effect.flatMap((service) =>
                  service.request(setup.workspaceId, setup.canvas)
                ),
                withQueue(queue)
              )
            );
            return { attempts: yield* Ref.get(attempts), lines };
          });

        const down = yield* flaky(Number.POSITIVE_INFINITY);
        const blip = yield* flaky(2);

        expect(down.attempts).toBe(4);
        expect(down.lines).toContain("ERROR canvas snapshot not queued");
        expect(blip.attempts).toBe(3);
        expect(blip.lines.filter((line) => line.startsWith("ERROR"))).toEqual(
          []
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "an oversize canvas is skipped with an ERROR log and nothing is sealed",
    () =>
      Effect.gen(function* () {
        const setup = yield* canvasWorkspace("sc08", {
          html: `<p>${"x".repeat(MAX_CANVAS_HTML)}</p>`,
        });
        yield* linkGrant(setup, "sc08link");
        const { service } = yield* snapshots;

        const { lines } = yield* capturingLogs(
          service.refresh(setup.workspaceId, setup.canvas)
        );

        expect(lines).toContain(
          "ERROR canvas snapshot skipped, canvas is too large"
        );
        expect(yield* storedSnapshot(setup)).toEqual([
          { html: null, syncedAt: null },
        ]);
      }).pipe(Effect.scoped)
  );
});
