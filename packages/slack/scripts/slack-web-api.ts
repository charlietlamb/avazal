type Params = Readonly<Record<string, unknown>>;

export interface SlackWebApiOptions {
  readonly apiUrl?: string;
  readonly token: string;
}

const formBody = (params: Params) =>
  new URLSearchParams(
    Object.entries(params).map(([key, value]) => [
      key,
      typeof value === "string" ? value : JSON.stringify(value),
    ])
  ).toString();

/* The live scripts post JSON except for the methods Slack only reads as a
   form; `send` hands back non-ok bodies so a seed can carry on past them. */
export const slackWebApi = ({
  token,
  apiUrl = "https://slack.com/api",
}: SlackWebApiOptions) => {
  const send = async <Body extends { readonly ok?: unknown }>(
    method: string,
    params: Params,
    form = false
  ): Promise<Body> => {
    const response = await fetch(`${apiUrl}/${method}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": form
          ? "application/x-www-form-urlencoded"
          : "application/json; charset=utf-8",
      },
      body: form ? formBody(params) : JSON.stringify(params),
    });
    if (response.status === 429) {
      const wait = Number(response.headers.get("retry-after") ?? "5");
      await Bun.sleep(wait * 1000);
      return send(method, params, form);
    }
    const body: Body = await response.json();
    return body;
  };

  const call = async <Body extends { readonly ok?: unknown }>(
    method: string,
    params: Params,
    form = false
  ): Promise<Body> => {
    const body = await send<Body & { readonly error?: unknown }>(
      method,
      params,
      form
    );
    if (body.ok !== true) {
      throw new Error(`${method} failed: ${String(body.error)}`);
    }
    return body;
  };

  return { call, send };
};
