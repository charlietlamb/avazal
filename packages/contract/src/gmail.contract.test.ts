import { expect, test } from "bun:test";
import {
  CalendarList,
  EventsList,
} from "@avazal/calendar/domain/calendar-wire";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import {
  HistoryList,
  Message,
  MessageList,
  Profile,
  SendAsList,
} from "@avazal/gmail/transport/wire";
import { Effect, type Schema } from "effect";
import { compare, type Drift, getJson, report } from "./compare";

const refreshToken = process.env.GMAIL_TEST_REFRESH_TOKEN;
const clientId = process.env.GOOGLE_TEST_CLIENT_ID;
const clientSecret = process.env.GOOGLE_TEST_CLIENT_SECRET;
const GOOGLE = "https://www.googleapis.com";

const realToken = async () => {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken ?? "",
      client_id: clientId ?? "",
      client_secret: clientSecret ?? "",
    }),
  });
  if (!response.ok) {
    throw new Error(`Google token refresh failed with ${response.status}`);
  }
  return ((await response.json()) as { access_token: string }).access_token;
};

const fakeSide = Effect.gen(function* () {
  const fake = yield* GmailFake;
  yield* fake.calendar.addCalendar({
    id: fake.emailAddress,
    primary: true,
    summary: fake.emailAddress,
  });
  const delivered = yield* fake.deliver({
    from: "Contract Sender <sender@example.com>",
    subject: "Contract check",
    text: "Does the fake still look like Gmail?",
  });
  const token = yield* Effect.promise(async () => {
    const response = await fetch(fake.tokenUrl, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: "contract",
      }),
    });
    return ((await response.json()) as { access_token: string }).access_token;
  });
  return { base: fake.baseUrl, token, messageId: delivered.id };
});

interface Side {
  readonly base: string;
  readonly token: string;
}

const endpoints = (messageId: string, historyId: string, calendarId: string) =>
  [
    ["gmail profile", Profile, "/gmail/v1/users/me/profile"],
    [
      "gmail messages.list",
      MessageList,
      "/gmail/v1/users/me/messages?maxResults=5",
    ],
    [
      "gmail messages.get full",
      Message,
      `/gmail/v1/users/me/messages/${messageId}?format=full`,
    ],
    [
      "gmail history.list",
      HistoryList,
      `/gmail/v1/users/me/history?startHistoryId=${historyId}`,
    ],
    ["gmail sendAs.list", SendAsList, "/gmail/v1/users/me/settings/sendAs"],
    [
      "calendar calendarList",
      CalendarList,
      "/calendar/v3/users/me/calendarList",
    ],
    [
      "calendar events.list",
      EventsList,
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?maxResults=5`,
    ],
  ] as const satisfies readonly (readonly [
    string,
    Schema.Schema.Any,
    string,
  ])[];

const firstMessage = async (side: Side) => {
  const list = (await getJson(
    `${side.base}/gmail/v1/users/me/messages?maxResults=1`,
    side.token
  )) as {
    messages?: { id: string }[];
  };
  return list.messages?.[0]?.id ?? "";
};

const firstCalendar = async (side: Side) => {
  const list = (await getJson(
    `${side.base}/calendar/v3/users/me/calendarList`,
    side.token
  )) as { items?: { id: string; primary?: boolean }[] };
  const items = list.items ?? [];
  return (items.find((item) => item.primary) ?? items[0])?.id ?? "";
};

const historyStart = async (side: Side) => {
  const profile = (await getJson(
    `${side.base}/gmail/v1/users/me/profile`,
    side.token
  )) as {
    historyId: string;
  };
  return String(Number(profile.historyId) - 1);
};

test.skipIf(!(refreshToken && clientId && clientSecret))(
  "the Gmail and Calendar fakes match the real APIs the app decodes",
  async () => {
    const real: Side = { base: GOOGLE, token: await realToken() };
    const drifts: Drift[] = await Effect.runPromise(
      Effect.gen(function* () {
        const fake = yield* fakeSide;
        return yield* Effect.promise(async () => {
          const realIds = [
            await firstMessage(real),
            await historyStart(real),
            await firstCalendar(real),
          ] as const;
          const fakeIds = [
            fake.messageId,
            await historyStart(fake),
            await firstCalendar(fake),
          ] as const;
          const realEndpoints = endpoints(...realIds);
          const fakeEndpoints = endpoints(...fakeIds);
          const results: Drift[] = [];
          for (const [index, [name, schema, path]] of realEndpoints.entries()) {
            const fakePath = fakeEndpoints[index]?.[2] ?? path;
            results.push(
              compare(
                name,
                schema as Schema.Schema<unknown, unknown>,
                await getJson(`${real.base}${path}`, real.token),
                await getJson(`${fake.base}${fakePath}`, fake.token)
              )
            );
          }
          return results;
        });
      }).pipe(Effect.provide(GmailFakeLive), Effect.scoped)
    );
    report(drifts);
    expect(
      drifts.filter(
        (drift) => drift.realDecodes !== null || drift.fakeDecodes !== null
      )
    ).toEqual([]);
  }
);
