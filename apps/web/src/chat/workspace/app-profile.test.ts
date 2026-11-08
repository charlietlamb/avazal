import { expect, test } from "bun:test";
import type { Member } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  AppAuthor,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { membersById } from "@/chat/directory/chat-directory";
import {
  appProfile,
  authorProfileId,
  cachedApp,
  isAppMember,
} from "@/chat/workspace/app-profile";

const WORKSPACE = ChatWorkspaceId.make("chws_apps");
const id = ExternalId.make;

const member = (externalId: string, kind: Member["kind"]): Member => ({
  workspaceId: WORKSPACE,
  externalId: id(externalId),
  orgExternalId: null,
  kind,
  name: externalId,
  displayName: null,
  title: null,
  email: null,
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

const app = (extra: Partial<AppAuthor> = {}): AppAuthor => ({
  appId: id("A0DEPLOY"),
  name: "Deploys",
  iconUrl: null,
  iconEmoji: null,
  memberId: null,
  ...extra,
});

const members = membersById([
  member("U0MAYA", "person"),
  member("U0GITHUB", "bot"),
  { ...member("U0FORMER", "person"), deleted: true },
]);

test("a person opens their own profile", () => {
  expect(
    authorProfileId({ _tag: "Member", memberId: id("U0MAYA") }, members)
  ).toBe(id("U0MAYA"));
});

test("an app with a known bot user opens that member", () => {
  expect(
    authorProfileId(
      { _tag: "App", ...app({ memberId: id("U0GITHUB") }) },
      members
    )
  ).toBe(id("U0GITHUB"));
});

test("an app posting through a bot profile or webhook opens by app id", () => {
  expect(authorProfileId({ _tag: "App", ...app() }, members)).toBe(
    id("A0DEPLOY")
  );
});

test("a Slack Connect app whose bot user we never synced opens by app id", () => {
  expect(
    authorProfileId(
      { _tag: "App", ...app({ memberId: id("U0EXTERNALBOT") }) },
      members
    )
  ).toBe(id("A0DEPLOY"));
});

test("an app whose user resolved to a person or placeholder opens by app id", () => {
  expect(
    authorProfileId(
      { _tag: "App", ...app({ memberId: id("U0FORMER") }) },
      members
    )
  ).toBe(id("A0DEPLOY"));
});

test("an unknown author has no profile", () => {
  expect(authorProfileId({ _tag: "Unknown" }, members)).toBeNull();
});

test("bots and apps are app members, people and Slackbot are not", () => {
  expect(isAppMember(member("U0GITHUB", "bot"))).toBe(true);
  expect(isAppMember(member("U0APP", "app"))).toBe(true);
  expect(isAppMember(member("U0MAYA", "person"))).toBe(false);
  expect(isAppMember(member("USLACKBOT", "system"))).toBe(false);
});

test("an app profile shows the app's name and icon as an app", () => {
  const { member: shown, presence } = appProfile(
    app({ iconUrl: "https://icons.example/deploy.png" }),
    WORKSPACE
  );
  expect(shown).toMatchObject({
    externalId: id("A0DEPLOY"),
    kind: "app",
    name: "Deploys",
    avatarUrl: "https://icons.example/deploy.png",
    email: null,
    timeZone: null,
    deleted: false,
  });
  expect(presence).toBeNull();
});

const posted = (at: number, author: AppAuthor) =>
  ({
    id: id(`${at}.000100`),
    sentAt: new Date(at),
    author: { _tag: "App", ...author },
  }) as unknown as ChatMessage;

test("a cached app is the latest name and icon it posted with", () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(chatKeys.messages(WORKSPACE, null), {
    messages: [
      posted(1, app({ name: "Old name" })),
      posted(3, app({ name: "Deploy bot" })),
    ],
  });
  queryClient.setQueryData(chatKeys.replies(WORKSPACE, null), {
    root: posted(2, app({ name: "Thread name" })),
    replies: [],
  });
  expect(cachedApp(queryClient, WORKSPACE, id("A0DEPLOY"))?.name).toBe(
    "Deploy bot"
  );
  expect(cachedApp(queryClient, WORKSPACE, id("A0OTHER"))).toBeNull();
});
