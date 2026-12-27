# ChakriQ Database Fallback Architecture

**Status:** Agreed architecture / implementation reference  
**Repository:** `MainulRu/ChakriQ`  
**Last documented:** 2026-12-28

## 1. Required database priority

ChakriQ must use a three-level database fallback:

1. **Firebase Firestore — Primary**
   - Use Firebase for normal reads and writes.
   - Firebase remains the highest-priority source whenever it is available and its quota permits operation.

2. **Cloudflare D1 — Secondary fallback**
   - Fall back to Cloudflare D1 when Firebase is unavailable or its quota is exhausted (including Firestore quota errors such as HTTP 429 / `RESOURCE_EXHAUSTED`).
   - D1 is the next preferred source after Firebase.

3. **GitHub database/snapshot — Final fallback**
   - Use the latest available GitHub-synchronized database snapshot only when both Firebase and Cloudflare D1 are unavailable or their quotas are exhausted.
   - GitHub is the last fallback, not the normal primary database.

## 2. Recovery and source selection

Always select the highest-priority available source:

| Firebase | Cloudflare D1 | Selected source |
|---|---|---|
| Available | Any status | Firebase |
| Unavailable | Available | Cloudflare D1 |
| Unavailable | Unavailable | GitHub snapshot |

When a higher-priority source recovers, ChakriQ should return to it automatically: GitHub → D1 when D1 recovers, and D1 → Firebase when Firebase recovers.

Do not keep using a lower-priority source after a higher-priority source has recovered and passed its availability/quota check.

## 3. GitHub snapshot safety

- GitHub must provide the latest successfully synchronized snapshot for final read fallback.
- Treat the GitHub snapshot as **read-only** unless a separate, durable write-back/queue-and-reconciliation mechanism is implemented and verified.
- Do not silently acknowledge writes that were not durably stored.
- Track snapshot generation/update time and expose its freshness so the app can identify stale fallback data.
- Synchronize/publish snapshots from the authoritative data source when service is available; do not use per-question GitHub commits as the normal write path.

## 4. Failure handling

- Detect quota exhaustion and service unavailability separately from ordinary application/data errors.
- Fall back only for recognized availability/quota failures; do not mask validation errors, malformed data, or permission/security errors as database quota failures.
- Record which source served the request. In question/history UI, show the source where appropriate (for example, `উৎস: Cloudflare D1` or `উৎস: GitHub Snapshot`).
- Avoid duplicate writes and preserve question IDs, exam history, and other canonical dataset fields across source transitions.

## 5. Non-negotiable priority

**Firebase → Cloudflare D1 → GitHub snapshot.**

This order applies both to fallback selection and automatic recovery. Do not reverse the order or remove GitHub as the final fallback.
