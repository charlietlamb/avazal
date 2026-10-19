import { SendVerdict } from "@avazal/schema/deliverability";
import { VerdictRequest } from "@avazal/schema/sending-health";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const decodeVerdict = Schema.decodeUnknownSync(SendVerdict);
const encodeRequest = Schema.encodeSync(VerdictRequest);

export const fetchVerdict = async (verdictRequest: VerdictRequest) =>
  decodeVerdict(
    await (
      await request(
        "/v1/mail/sending-health/verdict",
        jsonBody("POST", encodeRequest(verdictRequest))
      )
    ).json()
  );
