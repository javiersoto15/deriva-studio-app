export type RedemptionStatus = "active" | "expired" | "redeemed";

// One request at a time. A late response for a replaced code cannot confirm
// its successor. Local expiry stops polling but never proves a staff action.
export function watchRedemption(
  expiresAt: string,
  read: (signal: AbortSignal) => Promise<RedemptionStatus>,
  report: (status: RedemptionStatus) => void
) {
  const deadline = Date.parse(expiresAt) + 5_000;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  async function check() {
    if (controller.signal.aborted || !Number.isFinite(deadline)) return;
    const finalRead = Date.now() >= deadline;
    let status: RedemptionStatus | undefined;
    try {
      status = await read(controller.signal);
    } catch {
      // A transient connection failure is not a redemption result.
    }
    if (controller.signal.aborted) return;
    if (status) report(status);
    // Staff may already hold the row lock when an expiry read arrives.
    // Keep checking briefly for a committed debit, even after hiding the QR.
    if (status === "redeemed" || finalRead) return;
    const delay = status === "expired" ? 1000 : status ? 3000 : 5000;
    timer = setTimeout(check, Math.max(0, Math.min(delay, deadline - Date.now())));
  }
  void check();
  return () => {
    controller.abort();
    clearTimeout(timer);
  };
}
