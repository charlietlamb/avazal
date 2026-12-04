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
              Choose a workspace
            </div>
            <div className="flex flex-col [width:100%] gap-3">
              <div className="flex flex-col rounded-lg [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset]">
                <div className="flex items-center h-13 pr-2.5 pl-3 gap-3 shrink-0 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
                  <div className="flex items-center justify-center shrink-0 rounded-md bg-ink size-7">
                    <div className="rounded-xs shrink-0 [box-shadow:var(--color-background)_0px_0px_0px_2.5px_inset] size-2.75" />
                  </div>
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                    Autumn
                  </div>
                  <div className="flex items-center h-7 px-2.5 rounded-[7px] [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                      Join
                    </div>
                  </div>
                </div>
                <div className="flex items-center h-13 pr-2.5 pl-3 gap-3 shrink-0">
                  <div className="flex items-center justify-center shrink-0 rounded-md bg-ink size-7">
                    <div className="shrink-0 rounded-xs [box-shadow:var(--color-background)_0px_0px_0px_2.5px_inset] size-2.75" />
                  </div>
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                    Hatch Labs
                  </div>
                  <div className="flex items-center h-7 px-2.5 rounded-[7px] [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                      Accept invite
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-center h-9 rounded-md gap-2 shrink-0">
                <svg width="14" height="14" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M224,128a8,8,0,0,1-8,8H136v80a8,8,0,0,1-16,0V136H40a8,8,0,0,1,0-16h80V40a8,8,0,0,1,16,0v80h80A8,8,0,0,1,224,128Z" fill="var(--color-icon)" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-secondary text-sm/5">
                  Create a workspace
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
