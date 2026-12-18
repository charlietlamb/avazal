import { afterEach, expect, mock, test } from "bun:test";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/lib/site/home-copy";
import { registerLandingWebMcp } from "./landing-webmcp.js";
import { webMcpData } from "./landing-webmcp-data";

const register = () => registerLandingWebMcp(JSON.parse(webMcpData));

const documentDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "document"
);
const navigatorDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "navigator"
);

const withModelContext = (current, legacy) => {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { modelContext: current },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { modelContext: legacy },
  });
};

afterEach(() => {
  for (const [key, descriptor] of [
    ["document", documentDescriptor],
    ["navigator", navigatorDescriptor],
  ]) {
    if (descriptor) {
      Object.defineProperty(globalThis, key, descriptor);
    } else {
      Reflect.deleteProperty(globalThis, key);
    }
  }
});

test("registers public read-only tools on the document and removes them on cleanup", async () => {
  const registerTool = mock((_tool, _options) => Promise.resolve(undefined));
  const waitForToolsUntil = mock((_ready) => undefined);
  const legacy = mock();
  withModelContext(
    { registerTool, waitForToolsUntil },
    { registerTool: legacy }
  );

  const cleanup = register();

  expect(legacy).not.toHaveBeenCalled();
  expect(registerTool).toHaveBeenCalledTimes(2);
  expect(waitForToolsUntil).toHaveBeenCalledTimes(1);
  const [[ready]] = waitForToolsUntil.mock.calls;
  expect(await ready).toEqual([
    { status: "fulfilled", value: undefined },
    { status: "fulfilled", value: undefined },
  ]);
  const [[product, options], [docs, docsOptions]] = registerTool.mock.calls;
  expect(product.name).toBe("get_avazal_product_info");
  expect(docs.name).toBe("find_avazal_integration_docs");
  for (const tool of [product, docs]) {
    expect(tool.annotations.readOnlyHint).toBe(true);
  }
  expect(await product.execute({})).toMatchObject({
    name: "Avazal",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    overview: "https://docs.avazal.com/introduction",
  });
  expect(await docs.execute({ topic: "mcp" })).toMatchObject({
    topic: "mcp",
    resources: [
      { url: "https://docs.avazal.com/connect-mcp" },
      { url: "https://docs.avazal.com/connect-mcp#workspace-toolsets" },
    ],
  });
  for (const input of [
    {},
    { topic: "__proto__" },
    { topic: "https://example.com" },
  ]) {
    await expect(docs.execute(input)).rejects.toThrow(
      "Choose a documentation topic"
    );
  }
  expect(options.signal).toBe(docsOptions.signal);
  expect(options.signal.aborted).toBe(false);
  cleanup?.();
  expect(options.signal.aborted).toBe(true);
});

test("does not use the deprecated navigator context", () => {
  const registerTool = mock();
  withModelContext(undefined, { registerTool });

  expect(register()).toBeUndefined();
  expect(registerTool).not.toHaveBeenCalled();
});

test("a rejected registration does not prevent the next tool from registering", async () => {
  const registerTool = mock((tool) =>
    tool.name === "get_avazal_product_info"
      ? Promise.reject(
          new DOMException("Already registered", "InvalidStateError")
        )
      : Promise.resolve(undefined)
  );
  withModelContext({ registerTool });

  const cleanup = register();
  await Promise.resolve();

  expect(registerTool).toHaveBeenCalledTimes(2);
  cleanup?.();
});

test("does nothing without browser WebMCP support", () => {
  Reflect.deleteProperty(globalThis, "document");
  expect(register()).toBeUndefined();
  withModelContext();
  expect(register()).toBeUndefined();
});
