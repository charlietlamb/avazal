import { Schema } from "effect";

const isTaggedError = Schema.is(
  Schema.Struct({ _tag: Schema.String, message: Schema.String })
);

export const addPublicErrorCode = async (response: Response) => {
  const contentType = response.headers.get("content-type")?.split(";", 1)[0];
  if (
    response.status < 400 ||
    contentType?.trim().toLowerCase() !== "application/json"
  ) {
    return response;
  }

  const body: unknown = await response
    .clone()
    .json()
    .catch(() => undefined);
  if (!isTaggedError(body) || Object.hasOwn(body, "code")) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("etag");
  return Response.json(
    { ...body, code: body._tag },
    { status: response.status, statusText: response.statusText, headers }
  );
};
