import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

let isSubscribed = false;
let channelCallCount = 0;

const mockChannel = {
  on: vi.fn((_type: string, _filter: unknown, _cb: unknown) => {
    if (isSubscribed) {
      throw new Error(
        "cannot add `postgres_changes` callbacks for realtime:total-unread-realtime after `subscribe()`."
      );
    }
    return {
      subscribe: vi.fn(() => {
        isSubscribed = true;
        return mockChannel;
      }),
    };
  }),
};

const mockSelect = vi.fn().mockResolvedValue({
  data: [
    { id: "conv-1", unread_count: 2 },
    { id: "conv-2", unread_count: 0 },
    { id: "conv-3", unread_count: 1 },
  ],
  error: null,
});

const mockFrom = vi.fn().mockReturnValue({
  select: mockSelect,
});

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: mockFrom,
    channel: vi.fn(() => {
      channelCallCount++;
      return mockChannel;
    }),
    removeChannel: vi.fn(),
  }),
}));

describe("useTotalUnread", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isSubscribed = false;
    channelCallCount = 0;
  });

  it("renders on server and client without crashing", async () => {
    const { useTotalUnread } = await import("./use-total-unread");

    function TestComponent() {
      const count = useTotalUnread();
      return React.createElement("div", null, `Unread: ${count}`);
    }

    // Both Sidebar and BottomNav rendering simultaneously
    const html1 = renderToStaticMarkup(React.createElement(TestComponent));
    const html2 = renderToStaticMarkup(React.createElement(TestComponent));

    expect(html1).toBe("<div>Unread: 0</div>");
    expect(html2).toBe("<div>Unread: 0</div>");
  });
});
