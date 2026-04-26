export function debugLog(scope, event, data = {}) {
  if (globalThis.__GRC_DEBUG !== true) return;

  try {
    console.log(`[grc:${scope}] ${event}`, data);
  } catch {
    // Ignore logging failures in hostile page contexts.
  }
}
