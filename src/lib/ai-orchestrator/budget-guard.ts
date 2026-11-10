// ============================================================
// Budget Guard & Circuit Breaker (Wootech CRM)
// Protects tenants and SaaS operators from runaway AI token and voice costs.
// ============================================================

export interface AccountUsageSnapshot {
  accountId: string;
  tokensUsedThisMonth: number;
  monthlyTokenBudget: number;
  voiceMinutesUsedThisMonth: number;
  monthlyVoiceMinutesBudget: number;
}

export class BudgetGuard {
  /**
   * Verifies if an account is authorized to consume AI tokens.
   * Throws a circuit-breaker error if usage exceeds 100% of the budget.
   */
  static checkAiBudget(snapshot: AccountUsageSnapshot): {
    allowed: boolean;
    percentageUsed: number;
    reason?: string;
  } {
    if (snapshot.monthlyTokenBudget <= 0) {
      return { allowed: true, percentageUsed: 0 };
    }

    const percentageUsed = Math.round(
      (snapshot.tokensUsedThisMonth / snapshot.monthlyTokenBudget) * 100
    );

    if (percentageUsed >= 100) {
      return {
        allowed: false,
        percentageUsed,
        reason: `Orçamento mensal de tokens de IA atingido (${percentageUsed}%). Faça upgrade do plano ou recarregue créditos no Mega Admin.`,
      };
    }

    return {
      allowed: true,
      percentageUsed,
    };
  }

  /**
   * Verifies voice call minutes budget.
   */
  static checkVoiceBudget(snapshot: AccountUsageSnapshot): {
    allowed: boolean;
    percentageUsed: number;
    reason?: string;
  } {
    if (snapshot.monthlyVoiceMinutesBudget <= 0) {
      return { allowed: true, percentageUsed: 0 };
    }

    const percentageUsed = Math.round(
      (snapshot.voiceMinutesUsedThisMonth / snapshot.monthlyVoiceMinutesBudget) * 100
    );

    if (percentageUsed >= 100) {
      return {
        allowed: false,
        percentageUsed,
        reason: `Franquia de minutos de telefonia esgotada (${percentageUsed}%). Adquira minutos adicionais para continuar discando.`,
      };
    }

    return {
      allowed: true,
      percentageUsed,
    };
  }
}

