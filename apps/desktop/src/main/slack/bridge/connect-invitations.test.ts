import { describe, expect, test } from "bun:test";
import { makeFakeServer, makeFakeSlack } from "../slack-fake";
import { askBridge, bridgeLayer, runWithTestClock } from "./bridge-testing";
import { toInvitations } from "./connect-invitations";
import realInvites from "./fixtures/connect-invites-real.json";

const plain = (value: unknown): unknown => value;

const NOW = 1_800_000_000;
const LATER = NOW + 86_400;
const EARLIER = NOW - 86_400;

const partner = { id: "T0PARTNER", name: "Partner Co", domain: "partner" };
const home = { id: "T0HOME", name: "Avazal", domain: "avazal" };
const dana = {
  id: "U0DANA",
  name: "dana",
  profile: {
    real_name: "Dana Reyes",
    display_name: "",
    email: "dana@partner.co",
    image_48: "https://avatars.example/dana.png",
  },
};

const incoming = (extra: Record<string, unknown> = {}) => ({
  id: "I0INCOMING",
  direction: "incoming",
  status: "sent",
  invite_type: "channel",
  date_created: EARLIER,
  date_invalid: LATER,
  inviting_team: partner,
  inviting_user: dana,
  invite_payload: {
    channel: { id: "C0SHARED", name: "launch-room" },
    message: "Join us for launch planning",
  },
  sig: "sig",
  ...extra,
});

const accepted = (status: string, reviews: unknown[] = []) => ({
  approval_status: status,
  date_accepted: NOW,
  date_invalid: LATER,
  accepting_team: home,
  accepting_user: { id: "U0ME", name: "me", real_name: "Parity Tester" },
  reviews,
});

const stateOf = (row: Record<string, unknown>) =>
  toInvitations([row], NOW)[0]?.state;

describe("Slack Connect invitations from the session", () => {
  test("reads who invited whom, to what, with the message and dates", () => {
    expect(plain(toInvitations([incoming()], NOW))).toEqual([
      {
        id: "I0INCOMING",
        direction: "incoming",
        kind: "channel",
        state: "awaitingAcceptance",
        channel: { id: "C0SHARED", name: "launch-room" },
        team: { id: "T0PARTNER", name: "Partner Co", domain: "partner" },
        invitedBy: {
          id: "U0DANA",
          name: "Dana Reyes",
          email: "dana@partner.co",
          avatarUrl: "https://avatars.example/dana.png",
        },
        introducedBy: null,
        recipientEmail: null,
        viaLink: false,
        postingOnly: null,
        message: "Join us for launch planning",
        sentAt: EARLIER,
        expiresAt: LATER,
        acceptances: [],
      },
    ]);
  });

  test("tracks each organization's review once someone accepts", () => {
    const [invitation] = toInvitations(
      [
        incoming({
          acceptances: [
            accepted("pending_approval", [
              { type: "approval", reviewing_team: partner },
            ]),
          ],
        }),
      ],
      NOW
    );
    expect(invitation?.state).toBe("awaitingApproval");
    expect(invitation?.acceptances[0]?.person?.name).toBe("Parity Tester");
    expect(plain(invitation?.acceptances[0]?.reviews)).toEqual([
      { team: { ...partner }, state: "approved" },
      { team: { ...home }, state: "waiting" },
    ]);
  });

  test("names every state Slack's own client distinguishes", () => {
    expect(stateOf(incoming({ acceptances: [accepted("approved")] }))).toBe(
      "connected"
    );
    expect(
      stateOf(
        incoming({
          acceptances: [
            accepted("rejected", [{ type: "rejection", reviewing_team: home }]),
          ],
        })
      )
    ).toBe("declined");
    expect(
      stateOf(
        incoming({
          acceptances: [
            { ...accepted("pending_approval"), date_invalid: EARLIER },
          ],
        })
      )
    ).toBe("expired");
    expect(stateOf(incoming({ date_invalid: EARLIER }))).toBe("expired");
    expect(stateOf(incoming({ date_invalid: 0 }))).toBe("awaitingAcceptance");
    expect(stateOf(incoming({ status: "revoked" }))).toBe("revoked");
    expect(stateOf(incoming({ status: "requested" }))).toBe("requested");
    expect(
      stateOf(
        incoming({ status: "requested", invite_request: { date_denied: NOW } })
      )
    ).toBe("denied");
  });

  test("reads direct-message invitations, introductions and email recipients", () => {
    const [invitation] = toInvitations(
      [
        incoming({
          direction: "outgoing",
          invite_type: "im",
          inviting_team: home,
          recipient_email: "sam@partner.co",
          invite_payload: {
            message: "",
            introducing_user: { id: "U0INTRO", name: "intro" },
          },
        }),
      ],
      NOW
    );
    expect(invitation).toMatchObject({
      kind: "dm",
      direction: "outgoing",
      channel: null,
      recipientEmail: "sam@partner.co",
      message: null,
      introducedBy: { name: "intro" },
    });
  });

  test("accepts the public listing's nested shape and skips rows it can't read", () => {
    const nested = {
      direction: "outgoing",
      status: "sent",
      channel: { id: "C0OUT", name: "deals" },
      invite: {
        id: "I0NESTED",
        date_created: EARLIER,
        inviting_team: home,
        inviting_user: dana,
      },
    };
    expect(
      toInvitations([nested, { direction: "sideways" }, 3], NOW).map(
        ({ id, channel, team }) => ({
          id: String(id),
          channel: channel && { ...channel, id: String(channel.id) },
          team: team.name,
        })
      )
    ).toEqual([
      {
        id: "I0NESTED",
        channel: { id: "C0OUT", name: "deals" },
        team: "Avazal",
      },
    ]);
  });

  test("reads the rows Slack returned for a sent email invite and a revoked link", () => {
    const sentAt = realInvites[0]?.date_created ?? 0;
    expect(
      toInvitations(realInvites, sentAt + 60).map(
        ({ id, state, recipientEmail, viaLink, postingOnly, channel }) => ({
          id: String(id),
          state,
          recipientEmail,
          viaLink,
          postingOnly,
          channel: channel?.name,
        })
      )
    ).toEqual([
      {
        id: "I0CHWFSK4CD",
        state: "awaitingAcceptance",
        recipientEmail: "charlielambdev+connect@gmail.com",
        viaLink: false,
        postingOnly: true,
        channel: "sbprobe-read-3656",
      },
      {
        id: "I0CHLD6F8AK",
        state: "revoked",
        recipientEmail: null,
        viaLink: true,
        postingOnly: false,
        channel: "sbprobe-read-3656",
      },
    ]);
  });

  test("asks Slack the way its client does, through the bridge", async () => {
    const slack = makeFakeSlack({
      channels: [],
      workspace: { connectInvites: [incoming({ date_invalid: 0 })] },
    });
    const layer = bridgeLayer({
      transport: slack.transport,
      server: makeFakeServer({ channels: [] }).layer,
    });
    const outcome = await runWithTestClock(
      askBridge({ _tag: "ReadConnectInvitations", workspaceId: "chws_1" }),
      layer
    );
    expect(outcome).toMatchObject({
      _tag: "Done",
      value: [{ id: "I0INCOMING", state: "awaitingAcceptance" }],
    });
    expect(
      slack.calls.find((call) => call.method === "connectInvites.list")?.params
    ).toMatchObject({
      invite_types: '["channel","im"]',
      include_invite_requests: "true",
    });
  });
});
