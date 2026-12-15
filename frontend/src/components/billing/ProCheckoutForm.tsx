"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import {
  filterPromoCodeKeystroke,
  validatePromoCodeInput,
} from "@/lib/billing/billing-input";
import {
  startProCheckoutClient,
  validatePromoCodeClient,
  type PromoValidateResponse,
} from "@/lib/billing/checkout-client";
import {
  SUBSCRIPTION_PAYMENT_PROVIDER,
  SUBSCRIPTION_PLANS,
  formatPlanPrice,
  formatPlanPriceSuffix,
  getYearlyPlanSavings,
  type SubscriptionInterval,
} from "@/lib/subscription-plans";
import { useProAccess } from "@/lib/use-pro-access";

const PAYMENT_METHODS = [
  { id: "bkash", label: "bKash" },
  { id: "nagad", label: "Nagad" },
  { id: "bank", label: "Bank" },
] as const;

type Props = {
  initialPlan: SubscriptionInterval;
};

export function ProCheckoutForm({ initialPlan }: Props) {
  const { isPro, registered, proKnown } = useProAccess();
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionInterval>(initialPlan);
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]["id"]>("bkash");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<PromoValidateResponse | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(null);

  const planMeta = useMemo(
    () => SUBSCRIPTION_PLANS.find((p) => p.id === selectedPlan),
    [selectedPlan],
  );
  const yearlySavings = getYearlyPlanSavings();

  const listAmountBdt = planMeta?.amountBdt ?? 0;
  const chargeAmountBdt = appliedPromo?.amountBdt ?? listAmountBdt;
  const hasDiscount = appliedPromo !== null && chargeAmountBdt < listAmountBdt;

  const clearPromo = useCallback(() => {
    setAppliedPromo(null);
    setPromoError(null);
  }, []);

  const handleApplyPromo = useCallback(async () => {
    if (!promoInput.trim()) {
      clearPromo();
      return;
    }
    const promoCheck = validatePromoCodeInput(promoInput);
    if (!promoCheck.ok) {
      setAppliedPromo(null);
      setPromoError(promoCheck.message);
      return;
    }
    setPromoBusy(true);
    setPromoError(null);
    try {
      const result = await validatePromoCodeClient(selectedPlan, promoCheck.code);
      if (!result.ok) {
        setAppliedPromo(null);
        setPromoError(result.message);
        return;
      }
      setAppliedPromo(result.data);
    } finally {
      setPromoBusy(false);
    }
  }, [clearPromo, promoInput, selectedPlan]);

  const handlePlanChange = useCallback(
    (plan: SubscriptionInterval) => {
      setSelectedPlan(plan);
      setAppliedPromo(null);
      setPromoError(null);
    },
    [],
  );

  const handlePay = useCallback(async () => {
    setCheckoutMessage(null);
    setCheckoutBusy(true);
    try {
      const result = await startProCheckoutClient(selectedPlan, {
        method,
        promoCode: appliedPromo?.code ?? (promoInput.trim() || undefined),
      });
      if (!result.ok) {
        setCheckoutMessage(result.message);
        return;
      }
      setCheckoutMessage(
        "Payment started. Complete pay in your wallet app; Pro unlocks automatically after PayEurasia confirms payment.",
      );
    } finally {
      setCheckoutBusy(false);
    }
  }, [appliedPromo?.code, method, promoInput, selectedPlan]);

  if (!proKnown) {
    return <p className="text-center text-sm text-zinc-500">Checking your account…</p>;
  }

  if (isPro) {
    return (
      <p className="rounded-xl border border-zinc-800 bg-ink-900/50 p-6 text-center text-sm text-zinc-300">
        This account already has khatinews Pro.{" "}
        <Link href="/profile" className="text-accent hover:underline">
          View profile
        </Link>
      </p>
    );
  }

  if (!registered) {
    return (
      <div className="space-y-4 rounded-xl border border-zinc-800 bg-ink-900/50 p-6">
        <p className="text-sm text-zinc-400">
          Sign in to subscribe. News stays free without an account.
        </p>
        <Link
          href={`/sign-in?next=/pro/checkout?plan=${selectedPlan}`}
          className="block w-full rounded-lg bg-accent px-4 py-3 text-center text-sm font-semibold text-white dark:text-black"
        >
          Sign in
        </Link>
        <Link
          href={`/sign-up?next=/pro/checkout?plan=${selectedPlan}`}
          className="block w-full rounded-lg border border-zinc-700 px-4 py-2.5 text-center text-sm font-medium text-zinc-200"
        >
          Create an account
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ul className="space-y-3">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isYearly = plan.id === "yearly";
          const isSelected = plan.id === selectedPlan;
          return (
            <li key={plan.id}>
              <button
                type="button"
                onClick={() => handlePlanChange(plan.id)}
                className={`flex w-full flex-col gap-2 rounded-xl border px-4 py-3 text-left transition sm:flex-row sm:items-center sm:justify-between ${
                  isSelected
                    ? "border-accent ring-1 ring-accent/40 bg-accent/10"
                    : isYearly
                      ? "border-accent/35 bg-accent/5 hover:border-accent/50"
                      : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-100">
                    {plan.label}
                    <span className="ml-2 font-bengali font-normal text-zinc-400">
                      ({plan.labelBn})
                    </span>
                  </p>
                  {isYearly && yearlySavings ? (
                    <p className="mt-1 text-xs text-emerald-300">
                      Save {formatPlanPrice(yearlySavings.amountBdt)}/yr ({yearlySavings.percentOff}%
                      vs monthly)
                    </p>
                  ) : null}
                </div>
                <p className="font-display text-lg text-zinc-50">
                  {formatPlanPrice(plan.amountBdt)}
                  <span className="text-sm font-sans text-zinc-500">
                    {formatPlanPriceSuffix(plan.interval)}
                  </span>
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="rounded-xl border border-zinc-800 bg-ink-900/40 p-4">
        <label className="block text-sm font-medium text-zinc-200" htmlFor="promo-code">
          Promotional code
        </label>
        <p className="mt-1 text-xs text-zinc-500">
          Optional. Discount is verified on our server before checkout.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            id="promo-code"
            type="text"
            autoComplete="off"
            value={promoInput}
            onChange={(e) => {
              setPromoInput(filterPromoCodeKeystroke(e.target.value));
              setAppliedPromo(null);
              setPromoError(null);
            }}
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono uppercase text-zinc-100"
            placeholder="KN-EXAMPLE"
            maxLength={32}
          />
          <button
            type="button"
            disabled={promoBusy || !promoInput.trim()}
            onClick={() => void handleApplyPromo()}
            className="rounded-lg border border-zinc-600 px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-800 disabled:opacity-50"
          >
            {promoBusy ? "Checking…" : "Apply"}
          </button>
        </div>
        {appliedPromo ? (
          <p className="mt-2 text-sm text-emerald-300">
            {appliedPromo.code} applied — {appliedPromo.percentOff}% off this plan.
          </p>
        ) : null}
        {promoError ? <p className="mt-2 text-sm text-red-300">{promoError}</p> : null}
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-zinc-500">Payment method</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {PAYMENT_METHODS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMethod(item.id)}
              className={`rounded-lg border px-3 py-2 text-sm ${
                method === item.id
                  ? "border-accent bg-accent/10 text-zinc-100"
                  : "border-zinc-700 text-zinc-400 hover:border-zinc-600"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-ink-900/50 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm text-zinc-400">Total due today</p>
          <p className="text-right">
            {hasDiscount ? (
              <span className="mr-2 text-sm text-zinc-500 line-through">
                {formatPlanPrice(listAmountBdt)}
              </span>
            ) : null}
            <span className="font-display text-2xl text-zinc-50">
              {formatPlanPrice(chargeAmountBdt)}
            </span>
            {planMeta ? (
              <span className="text-sm text-zinc-500">
                {formatPlanPriceSuffix(planMeta.interval)}
              </span>
            ) : null}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={checkoutBusy || !planMeta}
        onClick={() => void handlePay()}
        className="w-full rounded-lg bg-accent px-4 py-3 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-70 dark:text-black"
      >
        {checkoutBusy
          ? "Starting checkout…"
          : planMeta
            ? `Pay ${formatPlanPrice(chargeAmountBdt)} — secure checkout`
            : "Pay"}
      </button>

      {checkoutMessage ? (
        <p className="text-center text-xs leading-relaxed text-zinc-400">{checkoutMessage}</p>
      ) : (
        <p className="text-center text-xs leading-relaxed text-zinc-500">
          Price is set on our server; {SUBSCRIPTION_PAYMENT_PROVIDER} confirms payment before Pro
          unlocks.
        </p>
      )}

      <Link href="/pro" className="block text-center text-sm text-zinc-500 hover:text-zinc-300">
        ← Back to plans
      </Link>
    </div>
  );
}