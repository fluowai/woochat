"use client";

import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Notification } from "@/types";
import type { RealtimeChannel } from "@supabase/supabase-js";

/**
 * Count of unread notifications for the current user. Used by the
 * sidebar and other layout surfaces to display a badge on the Notifications nav entry.
 *
 * Uses a shared external store so multiple components can subscribe to the same
 * realtime data without creating duplicate channels or triggering Supabase's
 * "cannot add postgres_changes callbacks after subscribe()" error.
 */

let unreadCount = 0;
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

  // head:true skips fetching rows — we only need the `count`
  // supabase-js returns alongside the (empty) response body.
  void (async () => {
    const { count, error } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .is("read_at", null);

    if (error) return;
    unreadCount = count ?? 0;
    notifyListeners();
  })();

  activeChannel = supabase
    .channel("notifications-unread-count")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "notifications" },
      (payload) => {
        if (payload.eventType === "INSERT") {
          const row = payload.new as Notification;
          if (!row.read_at) {
            unreadCount += 1;
            notifyListeners();
          }
        } else if (payload.eventType === "UPDATE") {
          const newRow = payload.new as Notification;
          if (newRow.read_at) {
            unreadCount = Math.max(0, unreadCount - 1);
            notifyListeners();
          }
        } else if (payload.eventType === "DELETE") {
          const oldRow = payload.old as Partial<Notification>;
          if (!oldRow.read_at) {
            unreadCount = Math.max(0, unreadCount - 1);
            notifyListeners();
          }
        }
      }
    )
    .subscribe();
}

function stopSubscription() {
  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
  }

  cleanupTimer = setTimeout(() => {
    cleanupTimer = null;
    if (listeners.size === 0 && activeChannel) {
      const supabase = createClient();
      supabase.removeChannel(activeChannel);
      activeChannel = null;
      unreadCount = 0;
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
  return unreadCount;
}

function getServerSnapshot(): number {
  return 0;
}

export function useUnreadNotifications(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
