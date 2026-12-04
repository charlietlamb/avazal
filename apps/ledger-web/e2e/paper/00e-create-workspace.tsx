export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip flex-col bg-primary-foreground antialiased text-xs/4">
      <div className="flex flex-col items-center w-360 h-225 px-6 shrink-0 bg-background">
        <div className="flex items-center justify-center grow basis-[0%] pb-10">
          <div className="flex flex-col items-start w-95 gap-7 shrink-0">
            <svg width="28" height="28" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="M9.75 1L14.25 1L16.75 3.5L14.25 5L15.25 6.25L14 7.5L10 7.5L8.75 6.25L9.75 5L7.25 3.5ZM20.4 4.55L22.65 8.45L21.74 11.86L19.19 10.45L18.6 11.94L16.9 11.48L14.9 8.02L15.35 6.31L16.94 6.55L16.99 3.64ZM22.65 15.55L20.4 19.45L16.99 20.36L16.94 17.45L15.35 17.69L14.9 15.98L16.9 12.52L18.6 12.06L19.19 13.55L21.74 12.14ZM14.25 23L9.75 23L7.25 20.5L9.75 19L8.75 17.75L10 16.5L14 16.5L15.25 17.75L14.25 19L16.75 20.5ZM3.6 19.45L1.35 15.55L2.26 12.14L4.81 13.55L5.4 12.06L7.1 12.52L9.1 15.98L8.65 17.69L7.06 17.45L7.01 20.36ZM1.35 8.45L3.6 4.55L7.01 3.64L7.06 6.55L8.65 6.31L9.1 8.02L7.1 11.48L5.4 11.94L4.81 10.45L2.26 11.86Z" fill="var(--color-ink)" />
            </svg>
            <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-page/7">
              Create a workspace
            </div>
            <div className="flex flex-col [width:100%] gap-3">
              <div className="flex items-center h-9 px-3 rounded-md shrink-0 [box-shadow:var(--color-ink)_0px_0px_0px_1px,#FFFFFF14_0px_0px_0px_3px] [background-color:var(--color-raised)]">
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-sm/5">
                  Autumn
                </div>
                <div className="w-px h-4.5 ml-px shrink-0 bg-ink" />
              </div>
              <div className="flex items-center h-11 gap-3 shrink-0">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Anyone with an autumn.dev email can join
                </div>
                <div className="flex items-center justify-end w-7.5 h-4.5 shrink-0 p-0.5 rounded-[999px] bg-ink">
                  <div className="rounded-[999px] shrink-0 bg-panel size-3.5" />
                </div>
              </div>
              <div className="flex items-center justify-center h-9 rounded-md shrink-0 bg-brand">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-sm/5">
                  Create workspace
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center pb-6 gap-2.5">
          <div className="flex items-center gap-1">
            <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              Signed in as charlie@autumn.dev ·
            </div>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-xs/4">
              Sign out
            </div>
          </div>
          <div className="flex items-center gap-5">
            <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
              Privacy
            </div>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
              Terms
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
