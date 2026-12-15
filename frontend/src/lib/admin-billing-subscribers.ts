import "server-only";

import type { User } from "@supabase/supabase-js";

import { sanitizeDisplayName } from "@/lib/auth-input";
import type {
  AdminBillingLastPayment,
  AdminBillingSubscriberRecord,
  AdminBillingSubscribersListResponse,
} from "@/lib/admin-billing-types";
import type { Database } from "@/lib/database.types";
import { isActiveProSubscription } from "@/lib/subscription-entitlement";
import { planRenews, subscriptionPeriodEnd } from "@/lib/subscription-plans";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";

type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PaymentRow = Database["public"]["Tables"]["payment_transactions"]["Row"];

const LIST_PAGE_SIZE = 100;

async function listAllAuthUsers(service: NonNullable<ReturnType<typeof createServiceRoleSupabaseClient>>) {
  const users: User[] = [];
  let page = 1;
  for (;;) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: LIST_PAGE_SIZE });
    if (error) throw new Error(error.message);
    users.push(...data.users);
    if (data.users.length < LIST_PAGE_SIZE) break;
    page += 1;
  }
  return users;
}

function mapLastPayment(row: PaymentRow | undefined): AdminBillingLastPayment | null {
  if (!row) return null;
  return {
    amountBdt: row.amount_bdt,
    status: row.status,
    paidAt: row.created_at,
    provider: row.provider,
  };
}

function mapSubscriber(
  subscription: SubscriptionRow,
  email: string,
  displayName: string | null,
  lastPayment: PaymentRow | undefined,
): AdminBillingSubscriberRecord {
  return {
    userId: subscription.user_id,
    email,
    displayName,
    subscriptionId: subscription.id,
    plan: subscription.plan,
    status: subscription.status,
    subscribedAt: subscription.created_at,
    periodStart: subscription.current_period_start,
    periodEnd: subscription.current_period_end,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    isActivePro: isActiveProSubscription(subscription),
    lastPayment: mapLastPayment(lastPayment),
  };
}

export async function listAdminBillingSubscribers(): Promise<AdminBillingSubscribersListResponse> {
  const service = createServiceRoleSupabaseClient();
  if (!service) {
    return {
      subscribers: [],
      configured: false,
      error: "Set NEXT_PUBLIC_SUPABASE_* and SUPABASE_SERVICE_ROLE_KEY to manage billing.",
    };
  }

  try {
    const [authUsers, profilesResult, subscriptionsResult, paymentsResult] = await Promise.all([
      listAllAuthUsers(service),
      service.from("profiles").select("id, display_name"),
      service.from("subscriptions").select("*"),
      service
        .from("payment_transactions")
        .select("*")
        .eq("status", "completed")
        .order("created_at", { ascending: false }),
    ]);

    if (profilesResult.error) throw new Error(profilesResult.error.message);
    if (subscriptionsResult.error) throw new Error(subscriptionsResult.error.message);
    if (paymentsResult.error) throw new Error(paymentsResult.error.message);

    const authById = new Map(authUsers.map((user) => [user.id, user]));
    const profileById = new Map(
      (profilesResult.data ?? []).map((row) => [
        row.id,
        row.display_name ? sanitizeDisplayName(row.display_name) : null,
      ]),
    );

    const latestPaymentByUser = new Map<string, PaymentRow>();
    for (const row of paymentsResult.data ?? []) {
      const payment = row as PaymentRow;
      if (!latestPaymentByUser.has(payment.user_id)) {
        latestPaymentByUser.set(payment.user_id, payment);
      }
    }

    const subscribers = (subscriptionsResult.data ?? [])
      .map((row) => {
        const subscription = row as SubscriptionRow;
        const authUser = authById.get(subscription.user_id);
        const email = authUser?.email ?? "—";
        const displayName = profileById.get(subscription.user_id) ?? null;
        return mapSubscriber(subscription, email, displayName, latestPaymentByUser.get(subscription.user_id));
      })
      .sort((a, b) => new Date(b.periodEnd).getTime() - new Date(a.periodEnd).getTime());

    return { subscribers, configured: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not list subscribers.";
    return { subscribers: [], configured: true, error: message };
  }
}

/** Extend the current billing period by one plan window (from period end if still active, else from now). */
export async function extendAdminBillingSubscription(userId: string): Promise<AdminBillingSubscriberRecord> {
  const service = createServiceRoleSupabaseClient();
  if (!service) {
    throw new Error("Supabase service role is not configured.");
  }

  const { data: subscription, error: subError } = await service
    .from("subscriptions")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (subError) throw new Error(subError.message);
  if (!subscription) throw new Error("No subscription row for this user.");

  const row = subscription as SubscriptionRow;
  const now = new Date();
  const periodEnd = new Date(row.current_period_end);
  const stillActive =
    (row.status === "active" || row.status === "trialing") &&
    !Number.isNaN(periodEnd.getTime()) &&
    periodEnd.getTime() > now.getTime();

  const periodStart = stillActive ? new Date(row.current_period_start) : now;
  const extendFrom = stillActive && !Number.isNaN(periodEnd.getTime()) ? periodEnd : now;
  const newEnd = subscriptionPeriodEnd(extendFrom, row.plan);

  const { data: updated, error: updateError } = await service
    .from("subscriptions")
    .update({
      status: "active",
      current_period_start: periodStart.toISOString(),
      current_period_end: newEnd.toISOString(),
      cancel_at_period_end: !planRenews(row.plan),
    })
    .eq("user_id", userId)
    .select("*")
    .single();
  if (updateError || !updated) throw new Error(updateError?.message ?? "Could not extend subscription.");

  const { data: authData } = await service.auth.admin.getUserById(userId);
  const { data: profile } = await service
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();

  const { data: payment } = await service
    .from("payment_transactions")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const displayName = profile?.display_name ? sanitizeDisplayName(profile.display_name) : null;
  return mapSubscriber(
    updated as SubscriptionRow,
    authData.user?.email ?? "—",
    displayName,
    payment as PaymentRow | undefined,
  );
}

export async function deleteAdminBillingSubscription(userId: string): Promise<void> {
  const service = createServiceRoleSupabaseClient();
  if (!service) {
    throw new Error("Supabase service role is not configured.");
  }
  const { error } = await service.from("subscriptions").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
}