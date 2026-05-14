export function delay(ms: number): Promise<void> {
  return new Promise(resolve => {
    window.setTimeout(resolve, ms);
  });
}

export async function waitUntil(
  predicate: () => boolean,
  opts: { intervalMs?: number; maxAttempts?: number } = {}
): Promise<boolean> {
  const intervalMs = opts.intervalMs ?? 200;
  const maxAttempts = opts.maxAttempts ?? 80;
  for (let i = 0; i < maxAttempts; i += 1) {
    if (predicate()) {
      return true;
    }
    await delay(intervalMs);
  }
  return false;
}
