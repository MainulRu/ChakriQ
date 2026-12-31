const ROOT_ADMIN_EMAIL = "mainul.ru.ac.bd@gmail.com";

const ADMIN_ACTIONS = new Set([
  "list",
  "listPublished",
  "listDrafts",
  "statusCounts",
  "updateDraft",
  "decide",
  "verifyDraft",
  "verifyPublished",
  "setStatus",
  "publishDraft",
  "publishDraftBulk",
  "deleteDraft",
  "createPublished",
  "updatePublished",
  "reviewPublished",
  "deletePublished",
  "deletePublishedBulk"
]);

const MODERATOR_ACTIONS = new Set([
  "list",
  "listPublished",
  "listDrafts",
  "decide",
  "verifyDraft",
  "verifyPublished",
  "setStatus"
]);

const QUESTION_EDITOR_ACTIONS = new Set([
  "listPublished",
  "listDrafts",
  "updateDraft"
]);

const SUPER_ADMIN_ACTIONS = new Set([
  ...ADMIN_ACTIONS,
  "backfillStatusStore",
  "statusStoreDiagnostics",
  "syncStatus",
  "retryStatusMirror",
  "retryGitHubSync",
  "retryFirebaseSync",
  "retryReviewGitHubSync",
  "listBanglaTopicCandidates",
  "decideBanglaTopicCandidate",
  "publishConfirmedBanglaTopicCandidates"
]);

export function canPerformUniversalReviewAction(
  actor: { admin?: boolean; role?: string; email?: string } | null | undefined,
  action: string
): boolean {
  if (!actor) return false;
  const role = String(actor.role || "").trim().toLowerCase();
  const email = String(actor.email || "").trim().toLowerCase();

  if (email === ROOT_ADMIN_EMAIL || role === "super_admin") {
    return SUPER_ADMIN_ACTIONS.has(action);
  }

  if (role === "admin" || (!role && actor.admin === true)) {
    return actor.admin === true && ADMIN_ACTIONS.has(action);
  }

  if (role === "moderator") return MODERATOR_ACTIONS.has(action);
  if (role === "question_editor") return QUESTION_EDITOR_ACTIONS.has(action);
  return false;
}

export function isVerifiedForPublish(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  return String((payload as { verificationStatus?: unknown }).verificationStatus || "") === "verified";
}
