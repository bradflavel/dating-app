/**
 * Runs some work and logs how long it took, as one line with no personal data. Used to
 * get real timings from Vercel's logs (Phase 7e), which don't record request durations
 * on the Hobby plan's runtime log API.
 */
export async function logTiming<T>(
  work: () => Promise<T>,
  line: (result: T, ms: number) => string,
) {
  const started = performance.now();
  const result = await work();
  console.info(line(result, Math.round(performance.now() - started)));
  return result;
}
