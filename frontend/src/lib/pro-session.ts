let sessionIsPro = false;

/** Latest confirmed Pro flag in this browser tab. Stays false until `/api/me/pro` says otherwise. */
export function sessionHasProAccess(): boolean {
  return sessionIsPro;
}

export function setSessionProAccess(isPro: boolean): void {
  sessionIsPro = isPro;
}
