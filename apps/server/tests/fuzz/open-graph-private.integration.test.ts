import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { GENERIC_SHARE_TITLE } from "@avazal/schema/api/open-graph";
import { it } from "@avazal/testing/effect-test";
import { findLeaks } from "@avazal/testing/property/leaks";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { connectSlack, SLACK } from "../chat/chat-write-harness";
import { API_ORIGIN } from "../worker/worker-harness";

const SECRET_TITLE = "Layoff plan SECRETOG";
const SECRET_CHANNEL = "ogprivate-launch";

const privateList = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const owner = `U0${slug.toUpperCase()}`;
    const channel = `C0${slug.toUpperCase()}PRIV`;
    const secret = yield* fake.surfaces.addList({
      title: SECRET_TITLE,
      user: SLACK.bob,
      schema: [],
      items: [],
    });
    yield* fake.addConversation({
      id: channel,
      kind: "private_channel",
      name: SECRET_CHANNEL,
      members: [owner, SLACK.bob],
      tabs: [{ type: "list", fileId: secret.id, label: "Plan" }],
    });
    yield* fake.shareFile(fake.baseUrl, {
      channel,
      fileId: secret.id,
      user: SLACK.bob,
    });
    return { fileId: secret.id, connected: yield* connectSlack(slug) };
  });

const openGraph = (id: string) =>
  Effect.flatMap(makeFetch, (fetch) =>
    Effect.promise(async () => {
      const response = await fetch(new Request(`${API_ORIGIN}/v1/og/${id}`));
      return { status: response.status, page: await response.text() };
    })
  );

const metaCount = (page: string) => page.match(/<meta /g)?.length;

it.live(ChatApiHarness, 180_000)("open graph for private objects", (it) => {
  it.effect(
    "LK-16: a private list's card says only Shared from Avazal, with no title, channel or workspace name",
    () =>
      Effect.gen(function* () {
        const { fileId, connected } = yield* privateList("ogone");
        const id = `lst_${fileId}`;

        const known = yield* connected.call(`/v1/shared/objects/${id}`);
        expect(known.body).toMatchObject({
          state: "denied",
          workspaceName: "Fake Workspace",
          sharerName: "bob",
          source: { _tag: "Private" },
        });

        const card = yield* openGraph(id);

        expect(card.status).toBe(200);
        expect(card.page).toContain(
          `<meta property="og:title" content="${GENERIC_SHARE_TITLE}">`
        );
        expect(card.page).toContain(`<title>${GENERIC_SHARE_TITLE}</title>`);
        expect(
          findLeaks("og", card.page, [
            SECRET_TITLE,
            "Layoff",
            "SECRETOG",
            SECRET_CHANNEL,
            "Plan",
            "Fake Workspace",
            "bob",
          ])
        ).toEqual([]);
        expect(metaCount(card.page)).toBe(
          metaCount((yield* openGraph("lst_F0NOTSHARED")).page)
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "LK-16: items, missing ids and hostile ids under the private list get the same generic card",
    () =>
      Effect.gen(function* () {
        const { fileId } = yield* privateList("ogtwo");
        const ids = [
          `lst_${fileId}`,
          `tsk_${fileId}.Rec0ANY`,
          `lst_${fileId}/x`,
          `lst_${fileId}%00`,
          `lst_${fileId}"><script>alert(1)</script>`,
          "lst_F0NOPE",
          "lst_",
          "nope",
        ];

        const cards = yield* Effect.forEach(ids, (id) => openGraph(id));

        expect(cards.map(({ status }) => status)).toEqual(
          ids.map((id) => (id.includes("/") ? 404 : 200))
        );
        for (const { page } of cards) {
          expect(page).not.toContain("<script>");
          expect(
            findLeaks("og", page, [
              SECRET_TITLE,
              "Layoff",
              "Fake Workspace",
              "bob",
            ])
          ).toEqual([]);
        }
        for (const { page } of cards.filter(({ status }) => status === 200)) {
          expect(page).toContain(GENERIC_SHARE_TITLE);
        }
      }).pipe(Effect.scoped)
  );
});
