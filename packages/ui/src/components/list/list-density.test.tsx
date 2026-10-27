import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { List } from "../list";

const rowText = (density?: "row" | "divided" | "relaxed" | "card" | "ruled") =>
  renderToStaticMarkup(
    <List density={density}>
      <List.Row>
        <List.Content>
          <List.Title>Title</List.Title>
          <List.Description>Description</List.Description>
        </List.Content>
      </List.Row>
    </List>
  );

const classOf = (markup: string, text: string) =>
  markup.match(new RegExp(`class="([^"]*)">${text}<`))?.[1].split(" ") ?? [];

describe("List text parts follow the list density", () => {
  test("row titles are medium ink and descriptions truncate", () => {
    const markup = rowText();
    expect(classOf(markup, "Title")).toContain("font-medium");
    expect(classOf(markup, "Title")).toContain("text-ink");
    expect(classOf(markup, "Description")).toContain("truncate");
  });

  test("divided titles are regular ink-secondary and descriptions wrap", () => {
    const markup = rowText("divided");
    expect(classOf(markup, "Title")).not.toContain("font-medium");
    expect(classOf(markup, "Title")).toContain("text-ink-secondary");
    expect(classOf(markup, "Description")).not.toContain("truncate");
  });

  test("relaxed titles are regular ink", () => {
    const title = classOf(rowText("relaxed"), "Title");
    expect(title).toContain("text-ink");
    expect(title).not.toContain("font-medium");
  });

  test("ruled descriptions are the muted 13px value line", () => {
    expect(classOf(rowText("ruled"), "Description")).toEqual([
      "max-w-110",
      "text-ink-muted",
      "text-label",
      "leading-5",
    ]);
  });
});
