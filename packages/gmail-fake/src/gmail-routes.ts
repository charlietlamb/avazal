import { notFound } from "./api-error";
import { API_PREFIX, type FakeState } from "./fake-state";
import {
  getAttachment,
  getMessage,
  listHistory,
  listMessages,
} from "./mail-reads";
import {
  type Route,
  type RouteContext,
  readJson,
  stringList,
} from "./route-context";
import { send } from "./sending";

const WATCH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const profile = ({ state }: RouteContext) =>
  Response.json({
    emailAddress: state.mailbox.emailAddress,
    messagesTotal: state.mailbox.messages.size,
    threadsTotal: new Set(
      [...state.mailbox.messages.values()].map((message) => message.threadId)
    ).size,
    historyId: String(state.mailbox.historyId),
  });

const watch = ({ state, now }: RouteContext) =>
  Response.json({
    historyId: String(state.mailbox.historyId),
    expiration: String(now + WATCH_TTL_MS),
  });

const stop = () => new Response(null, { status: 204 });

const sendAs = ({ state }: RouteContext) =>
  Response.json({
    sendAs: [
      {
        sendAsEmail: state.mailbox.emailAddress,
        displayName: "",
        isPrimary: true,
        isDefault: !state.aliases.some((alias) => alias.isDefault),
        ...(state.signature === null ? {} : { signature: state.signature }),
      },
      ...state.aliases.map((alias) => ({
        displayName: "",
        isDefault: false,
        isPrimary: false,
        ...alias,
      })),
    ],
  });

const batchModify = async ({ state, request }: RouteContext) => {
  const body = await readJson(request);
  const add = stringList(body.addLabelIds);
  const remove = stringList(body.removeLabelIds);
  for (const id of stringList(body.ids)) {
    state.mailbox.modify(id, add, remove);
  }
  return new Response(null, { status: 204 });
};

const routes: readonly Route[] = [
  { method: "GET", pattern: /^\/profile$/, run: profile },
  {
    method: "GET",
    pattern: /^\/messages$/,
    run: ({ state, url }) => listMessages(state, url),
  },
  {
    method: "GET",
    pattern: /^\/history$/,
    run: ({ state, url }) => listHistory(state, url),
  },
  { method: "GET", pattern: /^\/settings\/sendAs$/, run: sendAs },
  { method: "POST", pattern: /^\/watch$/, run: watch },
  { method: "POST", pattern: /^\/stop$/, run: stop },
  { method: "POST", pattern: /^\/messages\/send$/, run: send },
  { method: "POST", pattern: /^\/messages\/batchModify$/, run: batchModify },
  {
    method: "GET",
    pattern: /^\/messages\/([^/]+)\/attachments\/([^/]+)$/,
    run: ({ state, params }) =>
      getAttachment(state, params[0] ?? "", params[1] ?? ""),
  },
  {
    method: "GET",
    pattern: /^\/messages\/([^/]+)$/,
    run: ({ state, url, params }) => getMessage(state, params[0] ?? "", url),
  },
];

export const routeApi = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
): Promise<Response> => {
  const path = url.pathname.slice(API_PREFIX.length);
  for (const route of routes) {
    const match = route.method === request.method && path.match(route.pattern);
    if (match) {
      return Promise.resolve(
        route.run({ state, request, url, now, params: match.slice(1) })
      );
    }
  }
  return Promise.resolve(notFound());
};
