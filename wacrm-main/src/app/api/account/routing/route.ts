import { NextResponse } from "next/server";
import {
  requireRole,
  getCurrentAccount,
  toErrorResponse,
} from "@/lib/auth/account";
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from "@/lib/rate-limit";
import {
  DEFAULT_ROUTING_SETTINGS,
} from "@/lib/routing/round-robin";
import type { AccountRoutingSettings } from "@/types";

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const { data, error } = await ctx.supabase
      .from("accounts")
      .select("routing_settings")
      .eq("id", ctx.accountId)
      .single();

    if (error) {
      console.error("[GET /api/account/routing] fetch error:", error);
      return NextResponse.json(
        { routing_settings: DEFAULT_ROUTING_SETTINGS },
        { status: 200 }
      );
    }

    const settings: AccountRoutingSettings = {
      ...DEFAULT_ROUTING_SETTINGS,
      ...((data?.routing_settings as Partial<AccountRoutingSettings>) || {}),
    };

    return NextResponse.json({ routing_settings: settings });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireRole("admin");

    const limit = checkRateLimit(
      `admin:routing:${ctx.userId}`,
      RATE_LIMITS.adminAction
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid payload" },
        { status: 400 }
      );
    }

    const {
      round_robin_enabled,
      round_robin_only_online,
      sla_first_response_minutes,
      sla_warning_pct,
    } = body as Partial<AccountRoutingSettings>;

    const updatedSettings: AccountRoutingSettings = {
      round_robin_enabled: typeof round_robin_enabled === "boolean" ? round_robin_enabled : DEFAULT_ROUTING_SETTINGS.round_robin_enabled,
      round_robin_only_online: typeof round_robin_only_online === "boolean" ? round_robin_only_online : DEFAULT_ROUTING_SETTINGS.round_robin_only_online,
      sla_first_response_minutes:
        typeof sla_first_response_minutes === "number" &&
        sla_first_response_minutes >= 1 &&
        sla_first_response_minutes <= 1440
          ? Math.round(sla_first_response_minutes)
          : DEFAULT_ROUTING_SETTINGS.sla_first_response_minutes,
      sla_warning_pct:
        typeof sla_warning_pct === "number" &&
        sla_warning_pct >= 10 &&
        sla_warning_pct <= 99
          ? Math.round(sla_warning_pct)
          : DEFAULT_ROUTING_SETTINGS.sla_warning_pct,
    };

    const { data, error } = await ctx.supabase
      .from("accounts")
      .update({ routing_settings: updatedSettings })
      .eq("id", ctx.accountId)
      .select("routing_settings")
      .single();

    if (error) {
      console.error("[PATCH /api/account/routing] update error:", error);
      return NextResponse.json(
        { error: "Failed to update routing settings" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      routing_settings: data?.routing_settings ?? updatedSettings,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
