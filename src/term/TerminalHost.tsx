import { useEffect, useRef } from "react";
import { attach, detach, refit } from "./manager";

/** Mounts a persistent xterm session (owned by manager.ts) into the pane body. */
export function TerminalHost({ paneId }: { paneId: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    attach(paneId, host);
    const ro = new ResizeObserver(() => refit(paneId));
    ro.observe(host);
    return () => {
      ro.disconnect();
      detach(paneId, host);
    };
  }, [paneId]);

  return <div ref={ref} className="term-host" />;
}
