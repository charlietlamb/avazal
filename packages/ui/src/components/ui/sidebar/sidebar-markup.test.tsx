import { expect, test } from "bun:test";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { SidebarProvider } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { renderToStaticMarkup } from "react-dom/server";

const shell = (open: boolean) =>
  renderToStaticMarkup(
    <SidebarProvider defaultOpen={open}>
      <Sidebar>
        <SidebarItem>
          <SidebarItem.Button active>Inbox</SidebarItem.Button>
          <SidebarItem.Button className="pr-1">Drafts</SidebarItem.Button>
          <SidebarItem.Button render={<a href="/later" />}>
            Later
          </SidebarItem.Button>
        </SidebarItem>
      </Sidebar>
    </SidebarProvider>
  );

const SIDEBAR = /<div class="([^"]*)" data-state="(\w+)" data-collapsible="(\w*)" data-variant="inset" data-side="left" data-slot="sidebar">/;

test("the desktop sidebar is the inset offcanvas sidebar", () => {
  expect(shell(true).match(SIDEBAR)?.slice(2)).toEqual(["expanded", ""]);
  expect(shell(false).match(SIDEBAR)?.slice(2)).toEqual([
    "collapsed",
    "offcanvas",
  ]);
  expect(shell(true)).toContain(
    "group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]"
  );
});

test("item buttons keep the menu button data and active state", () => {
  const markup = shell(true);
  expect(markup).toContain(
    '<button type="button" data-slot="sidebar-menu-button" data-sidebar="menu-button" data-size="default" data-active=""'
  );
  expect(markup).toContain('<a href="/later" data-slot="sidebar-menu-button"');
  expect(markup).toContain("data-active:bg-tab-active");
  expect(markup).not.toContain("collapsible=icon");
});
