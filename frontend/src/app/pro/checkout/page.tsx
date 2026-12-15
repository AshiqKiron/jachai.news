"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";

import { ProCheckoutForm } from "@/components/billing/ProCheckoutForm";
import { ClientErrorBoundary } from "@/components/ClientErrorBoundary";
import { SUBSCRIPTION_PLANS, type SubscriptionInterval } from "@/lib/subscription-plans";

function parsePlan(value: string | null): SubscriptionInterval {
  if (value && SUBSCRIPTION_PLANS.some((p) => p.id === value)) {
    return value as SubscriptionInterval;
  }
  return "monthly";
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const initialPlan = useMemo(
    () => parsePlan(searchParams.get("plan")),
    [searchParams],
  );

  return <ProCheckoutForm initialPlan={initialPlan} />;
}

export default function ProCheckoutPage() {
  return (
    <div className="mx-auto max-w-lg space-y-6 pb-8">
      <header className="space-y-2 text-center">
        <h1 className="page-title">Checkout</h1>
        <p className="text-sm text-zinc-400">khatinews Pro — secure payment in Bangladeshi Taka</p>
      </header>
      <ClientErrorBoundary title="Checkout could not load">
        <Suspense fallback={<p className="text-center text-sm text-zinc-500">Loading checkout…</p>}>
          <CheckoutContent />
        </Suspense>
      </ClientErrorBoundary>
    </div>
  );
}