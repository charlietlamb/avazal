import { expect, test } from "bun:test";
import { Input } from "@avazal/ui/components/inputs/input";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { renderToStaticMarkup } from "react-dom/server";

test("an inline input preserves native search and validation attributes", () => {
  const html = renderToStaticMarkup(
    <Input
      aria-invalid
      defaultValue="search term"
      id="query"
      name="query"
      size={24}
      type="search"
      variant="inline"
    />
  );

  expect(html).toStartWith("<input");
  expect(html).toContain('type="search"');
  expect(html).toContain('name="query"');
  expect(html).toContain('size="24"');
  expect(html).toContain('value="search term"');
  expect(html).toContain('aria-invalid="true"');
  expect(html).toContain("bg-transparent");
});

test("composer and inset textareas keep their distinct sizing and native attributes", () => {
  const composer = renderToStaticMarkup(
    <Textarea
      defaultValue="Draft"
      name="message"
      readOnly
      rows={1}
      variant="composer"
    />
  );
  const inset = renderToStaticMarkup(
    <Textarea className="h-8" disabled variant="inset" />
  );

  expect(composer).toStartWith("<textarea");
  expect(composer).toContain('rows="1"');
  expect(composer).toContain('readOnly=""');
  expect(composer).toContain("field-sizing-content");
  expect(composer).toEndWith(">Draft</textarea>");
  expect(inset).toContain("disabled");
  expect(inset).toContain("h-8");
  expect(inset).not.toContain("field-sizing-content");
});
