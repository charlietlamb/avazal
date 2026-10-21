import { describe, expect, test } from "bun:test";
import { Effect, TestContext } from "effect";
import { GmailFake, GmailFakeLive } from "../src/gmail-fake";

const run = (body: Effect.Effect<void, never, GmailFake>) =>
  Effect.runPromise(
    body.pipe(
      Effect.provide(GmailFakeLive),
      Effect.provide(TestContext.TestContext)
    )
  );

const listing = (path: string) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    const response = yield* Effect.promise(() =>
      fetch(fake.tokenUrl, {
        method: "POST",
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: "c",
        }),
      })
    );
    const { access_token } = (yield* Effect.promise(() => response.json())) as {
      access_token: string;
    };
    return (query: string) =>
      Effect.promise(async () => {
        const listed = await fetch(`${fake.baseUrl}${path}&${query}`, {
          headers: { authorization: `Bearer ${access_token}` },
        });
        return { status: listed.status, body: await listed.json() };
      });
  });

const otherContacts = listing(
  "/v1/otherContacts?readMask=names,emailAddresses"
);

describe("Google People fake", () => {
  test("connections.list returns profiles and incremental updates", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const list = yield* listing(
          "/v1/people/me/connections?personFields=names,emailAddresses,photos,organizations"
        );
        const id = yield* fake.people.addConnection({
          email: "ada@acme.example",
          emails: ["ada@acme.example", "ada@home.example"],
          name: "Ada Lovelace",
          photoUrl: "https://photos.example/ada.png",
          company: "Acme",
          title: "Engineer",
        });
        const full = yield* list("requestSyncToken=true");
        expect(full.body.connections).toEqual([
          {
            resourceName: id,
            etag: "%c1-1",
            names: [{ displayName: "Ada Lovelace" }],
            emailAddresses: [
              { value: "ada@acme.example" },
              { value: "ada@home.example" },
            ],
            photos: [{ url: "https://photos.example/ada.png" }],
            organizations: [{ name: "Acme", title: "Engineer" }],
          },
        ]);

        yield* fake.people.updatePerson(id, { title: "CTO" });
        const changed = yield* list(
          `requestSyncToken=true&syncToken=${full.body.nextSyncToken}`
        );
        expect(changed.body.connections[0].organizations).toEqual([
          { name: "Acme", title: "CTO" },
        ]);
      })
    ));

  test("otherContacts.list returns nextSyncToken only on the last page", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const list = yield* otherContacts;
        yield* fake.people.addOtherContact({
          name: "Ada Lovelace",
          email: "ada@example.com",
        });
        yield* fake.people.addOtherContact({ email: "ben@example.com" });
        const first = yield* list("pageSize=1&requestSyncToken=true");
        const last = yield* list(
          `pageSize=1&requestSyncToken=true&pageToken=${first.body.nextPageToken}`
        );

        expect(first.body).toEqual({
          otherContacts: [
            {
              resourceName: "otherContacts/c1",
              etag: "%c1-1",
              names: [{ displayName: "Ada Lovelace" }],
              emailAddresses: [{ value: "ada@example.com" }],
            },
          ],
          nextPageToken: "1",
          totalSize: 2,
        });
        expect([
          last.body.otherContacts,
          last.body.nextPageToken,
          typeof last.body.nextSyncToken,
        ]).toEqual([
          [
            {
              resourceName: "otherContacts/c2",
              etag: "%c2-2",
              emailAddresses: [{ value: "ben@example.com" }],
            },
          ],
          undefined,
          "string",
        ]);
      })
    ));

  test("a sync token returns only the contact added since", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const list = yield* otherContacts;
        yield* fake.people.addOtherContact({ email: "ada@example.com" });
        const full = yield* list("requestSyncToken=true");
        yield* fake.people.addOtherContact({
          name: "Ben Ng",
          email: "ben@example.com",
        });
        const incremental = yield* list(
          `requestSyncToken=true&syncToken=${full.body.nextSyncToken}`
        );

        expect(incremental.body.otherContacts).toEqual([
          {
            resourceName: "otherContacts/c2",
            etag: "%c2-2",
            names: [{ displayName: "Ben Ng" }],
            emailAddresses: [{ value: "ben@example.com" }],
          },
        ]);
      })
    ));

  test("an expired sync token returns 400 EXPIRED_SYNC_TOKEN", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const list = yield* otherContacts;
        const full = yield* list("requestSyncToken=true");
        yield* fake.people.expireTokens();

        expect(
          yield* list(
            `requestSyncToken=true&syncToken=${full.body.nextSyncToken}`
          )
        ).toEqual({
          status: 400,
          body: {
            error: {
              code: 400,
              message:
                "Sync token is expired. Clear local cache and retry call without the sync token.",
              status: "FAILED_PRECONDITION",
              details: [
                {
                  "@type": "type.googleapis.com/google.rpc.ErrorInfo",
                  reason: "EXPIRED_SYNC_TOKEN",
                  domain: "people.googleapis.com",
                },
              ],
            },
          },
        });
      })
    ));
});
