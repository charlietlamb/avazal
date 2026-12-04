import { DOCS_URL } from "@avazal/schema/public/docs";
import { PRIVACY_EMAIL } from "../components/legal/legal-meta";
import { installerUrl } from "../lib/desktop/desktop-download";
import {
  DEVELOPER_DESCRIPTION,
  DEVELOPER_TITLE,
  developerResources,
  openApiResource,
} from "../lib/site/developer-resources";
import {
  DOWNLOAD_DESCRIPTION,
  PRICING_ACCESS_DETAILS,
  PRICING_DESCRIPTION,
  PRODUCT_DESCRIPTION,
} from "../lib/site/public-site";
import auth from "./markdown/auth.md?raw";
import home from "./markdown/index.md?raw";
import privacy from "./markdown/privacy.md?raw";

const MARKDOWN = "text/markdown";
const pricing = `# Avazal pricing and access\n\n${PRICING_DESCRIPTION}\n\n## Request access\n\n${PRICING_ACCESS_DETAILS}\n\n[Request access](/) · [Developer quickstart](https://docs.avazal.com/quickstart)\n`;
const notFound =
  "# Page not found\n\nThis Avazal page does not exist. See the [site index](/llms.txt) or [browse developer documentation](https://docs.avazal.com).\n";
const download = `# Download Avazal for macOS\n\n${DOWNLOAD_DESCRIPTION}\n\n- [Apple silicon](${installerUrl("arm64")})\n- [Intel](${installerUrl("x64")})\n`;

const about = `# About Avazal\n\n${PRODUCT_DESCRIPTION}\n\nWorkspace members choose what to connect and what their agents can access. See the [security overview](${DOCS_URL}/security) or [contact Avazal](/contact).\n`;
const contact = `# Contact Avazal\n\nEmail [${PRIVACY_EMAIL}](mailto:${PRIVACY_EMAIL}) for access and support. Do not send passwords, API keys or workspace content.\n\nFor vulnerability reports, see [security reporting](${DOCS_URL}/security#reporting-a-problem). For privacy and data requests, see the [Privacy Policy](/privacy).\n`;
const developers = [
  `# ${DEVELOPER_TITLE}`,
  DEVELOPER_DESCRIPTION,
  ...developerResources.map(
    ({ title, href, description }) => `## [${title}](${href})\n\n${description}`
  ),
  `[${openApiResource.title}](${openApiResource.href})\n`,
].join("\n\n");
const terms =
  "# Avazal Terms of Service\n\nRead the [full Terms of Service](/terms) for the terms that apply to using Avazal. For related information, see the [Privacy Policy](/privacy) or [contact Avazal](/contact).\n";

const pages = new Map([
  ["/", home],
  ["/about", about],
  ["/auth", auth],
  ["/contact", contact],
  ["/developers", developers],
  ["/download", download],
  ["/pricing", pricing],
  ["/privacy", privacy],
  ["/terms", terms],
]);

export const isReadRequest = (request: Request) =>
  request.method === "GET" || request.method === "HEAD";

function acceptsMarkdown(request: Request) {
  const preferences = new Map(
    request.headers
      .get("accept")
      ?.split(",")
      .map((range) => {
        const [type, ...parameters] = range.toLowerCase().split(";");
        const quality = parameters
          .map((parameter) => parameter.trim())
          .find((parameter) => parameter.startsWith("q="));
        return [type?.trim(), quality ? Number(quality.slice(2)) : 1] as const;
      })
  );
  const markdown = preferences.get(MARKDOWN) ?? 0;
  return (
    markdown > 0 &&
    markdown <= 1 &&
    markdown >= (preferences.get("text/html") ?? 0)
  );
}

const markdownResponse = (request: Request, body: string, status = 200) =>
  new Response(request.method === "HEAD" ? null : body, {
    status,
    headers: { "Content-Type": `${MARKDOWN}; charset=utf-8`, Vary: "Accept" },
  });

function publicMarkdown(request: Request, path: string) {
  const explicit = path.endsWith(".md");
  if (!(explicit || acceptsMarkdown(request))) {
    return;
  }
  const page = explicit ? path.slice(0, -3) : path;
  const body = pages.get(page === "/index" && explicit ? "/" : page);
  return body === undefined ? undefined : markdownResponse(request, body);
}

const isHtmlNotFound = (response: Response) =>
  response.status === 404 &&
  response.headers.get("content-type")?.startsWith("text/html");

const discardBody = (response: Response) =>
  response.body?.cancel().catch(() => undefined);

export async function negotiatePublicMarkdown(
  request: Request,
  path: string,
  render: (request: Request) => Response | Promise<Response>
) {
  const markdown = publicMarkdown(request, path);
  if (markdown) {
    return markdown;
  }

  const response = await render(request);
  const prefersMarkdown = acceptsMarkdown(request);
  if (response.status === 406 && prefersMarkdown) {
    const headers = new Headers(request.headers);
    headers.set("Accept", "text/html");
    const html = await render(new Request(request, { headers }));
    discardBody(html);
    if (isHtmlNotFound(html)) {
      discardBody(response);
      return markdownResponse(request, notFound, 404);
    }
  }
  if (isHtmlNotFound(response)) {
    if (prefersMarkdown) {
      discardBody(response);
      return markdownResponse(request, notFound, 404);
    }
    response.headers.append("Vary", "Accept");
  } else if (pages.has(path)) {
    response.headers.append("Vary", "Accept");
  }
  return response;
}
