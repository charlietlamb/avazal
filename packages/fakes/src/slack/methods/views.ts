import {
  isRecord,
  jsonParam,
  type Params,
  requiredParam,
  SlackError,
  textParam,
} from "../http/params";
import { TRIGGER_TTL_MS } from "../views/views-state";
import {
  conversationOf,
  type JsonObject,
  nextSequence,
} from "../workspace/workspace-state";
import {
  type Caller,
  type MethodContext,
  type MethodFamily,
  userMethod,
} from "./method";

const botOnly = (caller: Caller) => {
  if (caller.appId === undefined) {
    throw new SlackError({ code: "not_allowed_token_type" });
  }
};

const objectParam = (params: Params, key: string): JsonObject => {
  const value = jsonParam(params, key);
  if (!isRecord(value)) {
    throw new SlackError({ code: "invalid_arguments" });
  }
  return value;
};

const viewParam = (params: Params, type: "home" | "modal") => {
  const view = objectParam(params, "view");
  if (view.type !== type || !Array.isArray(view.blocks)) {
    throw new SlackError({ code: "invalid_arguments" });
  }
  return view;
};

const viewJson = (id: string, view: JsonObject) => ({
  view: { ...view, id, hash: `${id}.hash` },
});

const newViewId = (context: MethodContext) =>
  `V${String(nextSequence(context.state.workspace)).padStart(10, "0")}`;

const openModal = (context: MethodContext, caller: Caller) => {
  botOnly(caller);
  const { views } = context.state;
  const triggerId = requiredParam(context.params, "trigger_id");
  const trigger = views.triggers.get(triggerId);
  if (trigger === undefined) {
    throw new SlackError({ code: "invalid_trigger_id" });
  }
  views.triggers.delete(triggerId);
  if (context.now - trigger.issuedAt > TRIGGER_TTL_MS) {
    throw new SlackError({ code: "expired_trigger_id" });
  }
  const view = viewParam(context.params, "modal");
  const id = newViewId(context);
  views.modals.set(id, { id, userId: trigger.userId, view });
  return viewJson(id, view);
};

const updateModal = (context: MethodContext, caller: Caller) => {
  botOnly(caller);
  const id = requiredParam(context.params, "view_id");
  const modal = context.state.views.modals.get(id);
  if (modal === undefined) {
    throw new SlackError({ code: "not_found" });
  }
  modal.view = viewParam(context.params, "modal");
  return viewJson(id, modal.view);
};

const publishHome = (context: MethodContext, caller: Caller) => {
  botOnly(caller);
  const userId = requiredParam(context.params, "user_id");
  if (!context.state.workspace.users.has(userId)) {
    throw new SlackError({ code: "user_not_found" });
  }
  const view = viewParam(context.params, "home");
  context.state.views.homes.set(userId, view);
  return viewJson(`VHOME${userId}`, view);
};

const unfurl = (context: MethodContext, caller: Caller) => {
  botOnly(caller);
  const { params } = context;
  const channel = textParam(params, "channel");
  const unfurlId = textParam(params, "unfurl_id");
  if (channel === undefined && unfurlId === undefined) {
    throw new SlackError({ code: "invalid_arguments" });
  }
  if (channel !== undefined) {
    conversationOf(context.state.workspace, channel);
  }
  context.state.views.unfurls.push({
    at: context.now,
    channel,
    ts: textParam(params, "ts"),
    unfurlId,
    source: textParam(params, "source"),
    unfurls: objectParam(params, "unfurls"),
  });
  return {};
};

export const viewsMethods: MethodFamily = {
  "views.open": userMethod(openModal),
  "views.update": userMethod(updateModal),
  "views.publish": userMethod(publishHome),
  "chat.unfurl": userMethod(unfurl),
};
