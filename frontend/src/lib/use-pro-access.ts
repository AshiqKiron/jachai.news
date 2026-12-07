"use client";

import { useEffect, useState } from "react";

import { setSessionProAccess } from "@/lib/pro-session";

export type ClientProAccess = {
  isPro: boolean;
  registered: boolean;
  proKnown: boolean;
};

/** Session Pro flag for client components. Free and signed-out readers stay `isPro: false`. */
export function useProAccess(): ClientProAccess {
  const [isPro, setIsPro] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [proKnown, setProKnown] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/me/pro");
        if (!response.ok || cancelled) return;
        const payload = (await response.json()) as { isPro?: boolean; registered?: boolean };
        if (cancelled) return;
        const nextIsPro = Boolean(payload.isPro);
        setSessionProAccess(nextIsPro);
        setIsPro(nextIsPro);
        setRegistered(Boolean(payload.registered));
      } catch {
        /* non-Pro */
      } finally {
        if (!cancelled) setProKnown(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { isPro, registered, proKnown };
}
