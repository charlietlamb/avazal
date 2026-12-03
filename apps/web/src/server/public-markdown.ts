import { installerUrl } from "../lib/desktop/desktop-download";
import {
  DOWNLOAD_DESCRIPTION,
  PRICING_ACCESS_DETAILS,
  PRICING_DESCRIPTION,
} from "../lib/site/public-site";
import auth from "./markdown/auth.md?raw";
import home from "./markdown/index.md?raw";
import privacy from "./markdown/privacy.md?raw";

const MARKDOWN = "text/markdown";
const pricing = `# Avazal pricing and access\n\n${PRICING_DESCRIPTION}\n\n## Request access\n\n${PRICING_ACCESS_DETAILS}\n\n[Request access](/) · [Developer quickstart](https://docs.avazal.com/quickstart)\n`;
const notFound =
  "# Page not found\n\nThis Avazal page does not exist. See the [site index](/llms.txt) or [browse developer documentation](https://docs.avazal.com).\n";
const download = `# Download Avazal for macOS\n\n${DOWNLOAD_DESCRIPTION}\n\n- [Apple silicon](${installerUrl("arm64")})\n- [Intel](${installerUrl("x64")})\n`;

const pages = new Map([
  ["/", home],
  ["/auth", auth],
  ["/download", download],
  ["/pricing", pricing],
  ["/privacy", privacy],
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
