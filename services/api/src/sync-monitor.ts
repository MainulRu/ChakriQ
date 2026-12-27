export function safeSyncError(value: unknown): string {
  const message = String(value ?? "").trim().toLowerCase();
  if (!message) return "";
  if (/resource_exhausted|quota|rate.?limit|http\s+429/.test(message)) return "Quota or rate limit reached; retry after the limit resets.";
  if (/http\s+401|http\s+403|unauthori[sz]ed|forbidden|permission denied|invalid_grant/.test(message)) return "Authentication or permission error; check the service configuration.";
  if (/http\s+404|not found/.test(message)) return "The target resource was not found.";
  if (/source reference not found|http\s+409|http\s+422|conflict/.test(message)) return "Sync conflict; the source reference needs review before retrying.";
  if (/timeout|timed out|network|fetch failed|http\s+5\d\d/.test(message)) return "Temporary network or upstream service error.";
  return "Sync failed; detailed diagnostics remain in server logs.";
}

export function canManuallyRetryGitHubSync(status: unknown): boolean {
  return status === "retry" || status === "failed";
}
