import type { FailureClass } from "@avazal/schema/mail/sending/deliverability";

const ENHANCED_CODE = /(?:^|[\s-])([245]\.\d{1,3}\.\d{1,3})(?![.\d])/;

const NAMED: Readonly<Record<string, string>> = {
  "5.7.1": "Rejected as likely unsolicited mail",
  "4.7.28": "Delayed because of an unusual rate of mail from your domain",
  "5.7.26": "Rejected because the message failed DMARC",
  "5.7.27": "Rejected because the message failed SPF",
  "4.7.30": "Delayed because the message isn't signed with DKIM",
  "4.7.32": "Delayed because the From domain doesn't align with DKIM or SPF",
  "5.7.25": "Rejected because the sending server has no reverse DNS",
  "5.7.515":
    "Rejected as suspected spam because your domain doesn't meet Outlook's authentication requirements",
};

const BY_CLASS: Record<FailureClass, string> = {
  hard: "The address doesn't exist",
  soft: "Delivery was delayed or temporarily refused",
  policy: "Rejected by the receiving server's policy",
};

export interface ClassifiedFailure {
  readonly class: FailureClass;
  readonly code: string;
  readonly summary: string;
}

const codeOf = (status: string, diagnostic: string | undefined) => {
  const fromDiagnostic = ENHANCED_CODE.exec(diagnostic ?? "")?.[1];
  if (fromDiagnostic && NAMED[fromDiagnostic] !== undefined) {
    return fromDiagnostic;
  }
  return ENHANCED_CODE.exec(status)?.[1] ?? fromDiagnostic ?? status;
};

const classOf = (code: string): FailureClass => {
  const [klass, subject] = code.split(".");
  if (subject === "7") {
    return "policy";
  }
  if (klass === "5" && subject === "1") {
    return "hard";
  }
  return "soft";
};

export const classify = (
  status: string,
  diagnostic: string | undefined
): ClassifiedFailure => {
  const code = codeOf(status, diagnostic);
  const failureClass = classOf(code);
  return {
    code,
    class: failureClass,
    summary: NAMED[code] ?? BY_CLASS[failureClass],
  };
};

export const summaryOf = (code: string) =>
  NAMED[code] ?? BY_CLASS[classOf(code)];
