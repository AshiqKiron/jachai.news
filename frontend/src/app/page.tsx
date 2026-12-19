import { Suspense } from "react";

import { HomeStoryGridClient } from "@/components/HomeStoryGridClient";

export const dynamic = "force-static";

export default function HomePage() {
  return (
    <div className="space-y-6 pb-4">
      <section className="editorial-rule-b max-w-3xl pb-8">
        <h1 className="page-hero-title">একই খবর, বিভিন্ন কণ্ঠ।</h1>
        <p className="mt-4 font-bengali text-lg leading-relaxed text-zinc-600 dark:text-zinc-300">
          বাংলাদেশের জনপ্রিয় সব সংবাদমাধ্যমের একই খবর এক জায়গায় হাজির করে কোন মিডিয়া খবরটা কীভাবে
          দেখছে আর দেখাচ্ছে তা আপনি সহজেই তুলনা করতে পারবেন।
        </p>
      </section>

      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-800/30" />}>
        <HomeStoryGridClient />
      </Suspense>
    </div>
  );
}
