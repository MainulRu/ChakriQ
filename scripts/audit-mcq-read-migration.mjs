#!/usr/bin/env node
// Read-only migration audit. No network calls or writes to repository data.
// Usage: node scripts/audit-mcq-read-migration.mjs [snapshot.json] [diagnostics.json] [overlay.json]
import { readFile } from "node:fs/promises";

const [snapshotPath = "data/bcs_db/dataset/universal_admin_questions.json", diagnosticsPath, overlayPath] = process.argv.slice(2);
const read = async path => JSON.parse(await readFile(path, "utf8"));
const snapshot = await read(snapshotPath);
if (!Array.isArray(snapshot.questions)) throw new Error("Invalid snapshot: questions missing");
const byId = new Map();
const counts = { draft: 0, review: 0, published: 0, deleted: 0 };
for (const q of snapshot.questions) {
  if (!q.id || byId.has(q.id)) throw new Error("Missing or duplicate question ID: " + q.id);
  byId.set(q.id, q);
  if (q.deleted) counts.deleted++;
  else if (Object.hasOwn(counts, q.status)) counts[q.status]++;
  else throw new Error("Unexpected status: " + q.status);
}
console.log(JSON.stringify({ snapshot: { unique: byId.size, ...counts, reviewQueue: snapshot.reviewQueue?.length ?? null } }, null, 2));
if (!diagnosticsPath) {
  console.error("INCOMPLETE: provide authenticated diagnostics JSON and complete live overlay export before cutover.");
  process.exitCode = 2;
} else {
  const diagnostics = await read(diagnosticsPath);
  if (!diagnostics.success || !diagnostics.configured || !diagnostics.records) throw new Error("Invalid diagnostics response");
  const live = diagnostics.records;
  const differences = ["draft", "review", "published", "deleted"].filter(k => Number(live[k] ?? -1) !== counts[k]);
  console.log(JSON.stringify({ liveCounts: live, countDifferences: differences, backfill: diagnostics.backfill }, null, 2));
  if (!overlayPath) {
    console.error("INCOMPLETE: matching counts do not prove matching IDs or versions; provide complete overlay export.");
    process.exitCode = 2;
  } else {
    const overlay = await read(overlayPath);
    if (!overlay.complete || !Array.isArray(overlay.items)) throw new Error("Overlay export must explicitly be complete");
    const seen = new Set();
    const mismatches = [];
    for (const q of overlay.items) {
      if (!q.id || seen.has(q.id)) throw new Error("Duplicate or missing overlay ID: " + q.id);
      seen.add(q.id);
      const base = byId.get(q.id);
      if (!base || base.status !== q.status || !!base.deleted !== !!q.deleted || Number(base.version || 0) !== Number(q.version || 0) || String(base.updatedAt || "") !== String(q.updatedAt || "")) mismatches.push(q.id);
    }
    const absent = [...byId.keys()].filter(id => !seen.has(id));
    console.log(JSON.stringify({ overlayRecords: seen.size, mismatches: mismatches.length, missingFromOverlay: absent.length }, null, 2));
    if (differences.length || mismatches.length || absent.length || !diagnostics.backfill?.complete) {
      console.error("BLOCKED: reconcile status records before GitHub-only cutover.");
      process.exitCode = 1;
    } else console.log("Status metadata matches. Payload parity and live end-to-end testing are still required.");
  }
}
