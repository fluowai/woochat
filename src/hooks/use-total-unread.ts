"use client";

import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Conversation } from "@/types";
import type { RealtimeChannel } from "@supabase/supabase-js";

/**
 * Count of conversations with at least one unread inbound message for
 * the current user. Used by the sidebar and mobile bottom navigation to surface
 * a live badge on the Inbox nav entry.
 *
 * Uses a shared external store so multiple components (e.g. Sidebar + BottomNav)
 * can subscribe to the same realtime data without creating duplicate channels
 * or triggering Supabase's "cannot add postgres_changes callbacks after subscribe()" error.
 */

let totalUnread = 0;
const countsMap = new Map<string, number>();
const listeners = new Set<() => void>();
let activeChannel: RealtimeChannel | null = null;
let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function startSubscription() {
  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }

  if (activeChannel) {
    return;
  }

  const supabase = createClient();

  // Initial load. RLS scopes this to the signed-in user automatically —
  // no explicit user_id filter needed here.
  void (async () => {
    const { data, error } = await supabase
      .from("conversations")
      .select("id, unread_count");

    if (error || !data) return;

    countsMap.clear();
    let sum = 0;
    for (const row of data as { id: string; unread_count: number }[]) {
      const n = row.unread_count ?? 0;
      countsMap.set(row.id, n);
      if (n > 0) sum += 1;
    }
    totalUnread = sum;
    notifyListeners();
  })();

  activeChannel = supabase
    .channel("total-unread-realtime")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "conversations" },
      (payload) => {
        if (payload.eventType === "DELETE") {
          const oldRow = payload.old as Partial<Conversation>;
          if (oldRow.id) countsMap.delete(oldRow.id);
        } else {
          const row = payload.new as Conversation;
          countsMap.set(row.id, row.unread_count ?? 0);
        }

        // Recompute — cheap, conversations per user stay small.
        let sum = 0;
        for (const n of countsMap.values()) {
          if (n > 0) sum += 1;
        }

        if (sum !== totalUnread) {
          totalUnread = sum;
          notifyListeners();
        }
      }
    )
    .subscribe();
}

function stopSubscription() {
  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
  }

  // Debounce teardown to avoid thrashing during route transitions or React StrictMode
  cleanupTimer = setTimeout(() => {
    cleanupTimer = null;
    if (listeners.size === 0 && activeChannel) {
      const supabase = createClient();
      supabase.removeChannel(activeChannel);
      activeChannel = null;
      countsMap.clear();
      totalUnread = 0;
    }
  }, 2000);
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  if (listeners.size === 1) {
    startSubscription();
  }

  return () => {
    listeners.delete(callback);
    if (listeners.size === 0) {
      stopSubscription();
    }
  };
}

function getSnapshot(): number {
  return totalUnread;
}

function getServerSnapshot(): number {
  return 0;
}

export function useTotalUnread(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
