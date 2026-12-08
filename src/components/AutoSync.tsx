"use client";

import { useEffect, useRef } from "react";
import { syncNotion } from "@/app/actions";

// Notion is the source of truth for reading statuses, so the app pulls it on
// its own: on mount and whenever the (installed PWA) window comes back to the
// foreground, unless the last sync is recent. The page renders from the local
// copy right away; syncNotion revalidates it, so fresh data replaces it.
const STALE_AFTER_MS = 60_000;

export default function AutoSync({ lastSyncAt }: { lastSyncAt: string | null }) {
  const lastSync = useRef(lastSyncAt ? Date.parse(lastSyncAt) : 0);
  const running = useRef(false);

  useEffect(() => {
    async function syncIfStale() {
      if (running.current || document.visibilityState !== "visible") return;
      if (Date.now() - lastSync.current < STALE_AFTER_MS) return;
      running.current = true;
      // Counts failed attempts too, so a Notion outage isn't retried on every focus.
      lastSync.current = Date.now();
      try {
        await syncNotion();
      } catch {
        // Offline or a server error: the page keeps the last synced copy.
      } finally {
        running.current = false;
      }
    }

    syncIfStale();
    document.addEventListener("visibilitychange", syncIfStale);
    return () => document.removeEventListener("visibilitychange", syncIfStale);
  }, []);

  return null;
}
