import { SendVerdict } from "@avazal/schema/mail/sending/deliverability";
import { VerdictRequest } from "@avazal/schema/mail/sending/sending-health";
import { Schema } from "effect";
import { jsonBody, request } from "@/lib/network/api";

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
