import {
  ACCESS_REQUESTS_PATH,
  AccessRequest,
  type AccessRequestInput,
  MY_ACCESS_REQUEST_PATH,
} from "@avazal/schema/access/requests";
import { Schema } from "effect";
import { jsonBody, requestJson } from "@/lib/network/api";

export const fetchMyAccessRequest = (signal?: AbortSignal) =>
  requestJson(Schema.NullOr(AccessRequest), MY_ACCESS_REQUEST_PATH, {
    signal,
  });

export const sendAccessRequest = (input: AccessRequestInput) =>
  requestJson(AccessRequest, ACCESS_REQUESTS_PATH, jsonBody("POST", input));
