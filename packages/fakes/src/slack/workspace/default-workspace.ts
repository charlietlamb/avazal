import { postMessage } from "../messages/messages";
import { changeReaction } from "../messages/reactions";
import { addConversation, addUser } from "./setup";
import type { WorkspaceState } from "./workspace-state";

export const DEFAULT_WORKSPACE = {
  team: "T0FAKE",
  alice: "U0ALICE",
  bob: "U0BOB",
  general: "C0GENERAL",
  secret: "C0SECRET",
  dm: "D0ALICEBOB",
} as const;

export const seedDefaultWorkspace = (
  workspace: WorkspaceState,
  now: number
) => {
  const { alice, bob, general, secret, dm } = DEFAULT_WORKSPACE;
  addUser(workspace, {
    id: alice,
    name: "alice",
    realName: "Alice Archer",
    email: "alice@fake.example",
    title: "Founder",
    isAdmin: true,
  });
  addUser(workspace, {
    id: bob,
    name: "bob",
    realName: "Bob Baker",
    email: "bob@fake.example",
    title: "Engineer",
  });
  const members = [alice, bob];
  addConversation(workspace, now, {
    id: general,
    kind: "public_channel",
    name: "general",
    members,
    isGeneral: true,
    topic: "Company-wide announcements",
    purpose: "This channel is for working on a project.",
  });
  addConversation(workspace, now, {
    id: secret,
    kind: "private_channel",
    name: "secret",
    members: [alice],
  });
  addConversation(workspace, now, { id: dm, kind: "im", members });
  workspace.emoji.set(
    "partyparrot",
    "https://emoji.slack-edge.com/fake/partyparrot.gif"
  );
  workspace.emoji.set("parrot", "alias:partyparrot");
  const post = (
    channel: string,
    user: string,
    text: string,
    threadTs?: string
  ) =>
    postMessage(workspace, now, {
      channel,
      user,
      text,
      ...(threadTs === undefined ? {} : { threadTs }),
    }).ts;
  const hello = post(general, alice, "Morning all! Standup in 10.");
  post(general, bob, "On my way");
  const launch = post(general, alice, "Launch checklist is in the doc");
  post(general, bob, "Looks good to me", launch);
  post(general, alice, "Thanks, shipping Friday", launch);
  changeReaction(
    workspace,
    now,
    { channel: general, ts: hello, user: bob, name: "+1" },
    true
  );
  post(secret, alice, "Draft Q4 numbers, not for sharing yet");
  post(dm, bob, "Got a sec to review my PR?");
};
