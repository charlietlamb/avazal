import { toast } from "@avazal/ui/components/toast/show-toast";
import type { SourcesSearch } from "@/ledger/features/sources/sources-search";
import { connectSource } from "@/ledger/queries/source-queries";

type GmailOutcome = NonNullable<SourcesSearch["gmail"]>;

type LinkGmail = (callbackPath: string, errorPath: string) => Promise<unknown>;

const resultPath = (outcome: GmailOutcome) => `/sources?gmail=${outcome}`;

const TOAST = "source-setup";
const STARTED = "avazal.gmail.started";

export const startGmail = () => sessionStorage.setItem(STARTED, "1");

const started = () => sessionStorage.getItem(STARTED) !== null;

const bindLinked = async () => {
  sessionStorage.removeItem(STARTED);
  const { url } = await connectSource({ kind: "gmail" });
  const next = new URL(url, window.location.origin);
  window.location.assign(
    next.searchParams.get("gmail") === "link" ? resultPath("failed") : url
  );
};

const stepsOf = (
  link: LinkGmail
): Readonly<Record<GmailOutcome, () => unknown>> => ({
  connected: () => toast.success({ id: TOAST, title: "Gmail connected" }),
  failed: () => toast.error({ id: TOAST, title: "Couldn’t connect Gmail" }),
  link: () =>
    started() ? link(resultPath("linked"), resultPath("failed")) : undefined,
  linked: () => (started() ? bindLinked() : undefined),
});

export const followGmail = (outcome: GmailOutcome, link: LinkGmail) => {
  const steps = stepsOf(link);
  return Promise.resolve().then(steps[outcome]).catch(steps.failed);
};
