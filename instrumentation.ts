/**
 * Starts the background update check when the Next.js server boots. Skipped
 * during builds and in the edge runtime.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { startAutoCheck } = await import("./lib/updater");
  startAutoCheck();
}
