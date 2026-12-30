import test from "node:test";
import assert from "node:assert/strict";
import {
  canPerformUniversalReviewAction,
  isVerifiedForPublish
} from "../services/api/src/universal-review-permissions.ts";

test("publish requires an explicit verified status", () => {
  assert.equal(isVerifiedForPublish({ verificationStatus: "verified" }), true);
  assert.equal(isVerifiedForPublish({ verificationStatus: "pending" }), false);
  assert.equal(isVerifiedForPublish({}), false);
  assert.equal(isVerifiedForPublish(null), false);
});

test("super admin can perform all supported review and sync actions", () => {
  const actor = { role: "super_admin", admin: true };
  for (const action of [
    "list", "listDrafts", "updateDraft", "decide", "verifyDraft",
    "verifyPublished", "setStatus", "publishDraft", "publishDraftBulk", "deleteDraft", "deletePublishedBulk",
    "backfillStatusStore", "statusStoreDiagnostics", "retryStatusMirror", "retryGitHubSync",
    "retryFirebaseSync"
  ]) assert.equal(canPerformUniversalReviewAction(actor, action), true);
});

test("admin gets explicit content-management permissions but not system sync controls", () => {
  const actor = { role: "admin", admin: true };
  for (const action of [
    "list", "listDrafts", "updateDraft", "decide", "verifyDraft",
    "verifyPublished", "setStatus", "publishDraft", "publishDraftBulk", "deleteDraft", "deletePublishedBulk"
  ]) assert.equal(canPerformUniversalReviewAction(actor, action), true);
  for (const action of [
    "backfillStatusStore", "retryStatusMirror", "retryGitHubSync",
    "retryFirebaseSync", "unknown"
  ]) assert.equal(canPerformUniversalReviewAction(actor, action), false);
});

test("moderator is limited to review and verification actions", () => {
  const actor = { role: "moderator", admin: false };
  for (const action of ["list", "listDrafts", "decide", "verifyDraft", "verifyPublished", "setStatus"])
    assert.equal(canPerformUniversalReviewAction(actor, action), true);
  for (const action of ["updateDraft", "publishDraft", "deleteDraft", "deletePublishedBulk", "retryStatusMirror"])
    assert.equal(canPerformUniversalReviewAction(actor, action), false);
});

test("question editor can read drafts and edit, but cannot verify or publish", () => {
  const actor = { role: "question_editor", admin: false };
  assert.equal(canPerformUniversalReviewAction(actor, "listDrafts"), true);
  assert.equal(canPerformUniversalReviewAction(actor, "updateDraft"), true);
  assert.equal(canPerformUniversalReviewAction(actor, "verifyDraft"), false);
  assert.equal(canPerformUniversalReviewAction(actor, "publishDraft"), false);
  assert.equal(canPerformUniversalReviewAction(actor, "deletePublishedBulk"), false);
});

test("unknown roles and non-admin legacy actors are denied", () => {
  assert.equal(canPerformUniversalReviewAction({ role: "student", admin: false }, "listDrafts"), false);
  assert.equal(canPerformUniversalReviewAction({ role: "admin", admin: false }, "publishDraft"), false);
  assert.equal(canPerformUniversalReviewAction(null, "list"), false);
});

test("bulk GitHub publishing is limited to Admin and Super Admin", () => {
  assert.equal(canPerformUniversalReviewAction({ role: "admin", admin: true }, "publishDraftBulk"), true);
  assert.equal(canPerformUniversalReviewAction({ role: "super_admin", admin: true }, "publishDraftBulk"), true);
  assert.equal(canPerformUniversalReviewAction({ role: "moderator", admin: false }, "publishDraftBulk"), false);
  assert.equal(canPerformUniversalReviewAction({ role: "question_editor", admin: false }, "publishDraftBulk"), false);
});
