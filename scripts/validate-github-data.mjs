import { existsSync, readFileSync } from "node:fs";

const canonicalPath = "data/bcs_db/dataset/bcs_preliminary_question_bank.json";
const adminSnapshotPath = "data/bcs_db/dataset/universal_admin_questions.json";

function readJson(path, required = true) {
  if (!existsSync(path)) {
    if (required) throw new Error(`Required JSON file is missing: ${path}`);
    return null;
  }
  try {
    const raw = readFileSync(path, "utf8");
    return JSON.parse(path === adminSnapshotPath ? raw.replace(/\\\\n\\s*$/, "") : raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${path}: ${error.message}`);
  }
}

const canonical = readJson(canonicalPath);
if (!canonical || typeof canonical !== "object" || Array.isArray(canonical)) {
  throw new Error(`Canonical dataset must be a JSON object: ${canonicalPath}`);
}
if (canonical.metadata !== undefined && (typeof canonical.metadata !== "object" || canonical.metadata === null)) {
  throw new Error("Canonical dataset metadata must be an object when present.");
}
console.log(`Canonical dataset: valid JSON (${canonicalPath})`);

const snapshot = readJson(adminSnapshotPath, false);
if (!snapshot) {
  console.warn(`Admin snapshot: not created yet (${adminSnapshotPath}). This is a warning, not a fabricated/empty snapshot.`);
  console.log("SNAPSHOT_STATE=missing");
} else {
  if (typeof snapshot !== "object" || Array.isArray(snapshot) || !Array.isArray(snapshot.questions)) {
    throw new Error("Admin snapshot must be an object containing a questions array.");
  }
  if (snapshot.reviewQueue !== undefined && !Array.isArray(snapshot.reviewQueue)) {
    throw new Error("Admin snapshot reviewQueue must be an array when present.");
  }
  const reviewCount = Array.isArray(snapshot.reviewQueue) ? snapshot.reviewQueue.length : 0;
  console.log(`Admin snapshot: valid; questions=${snapshot.questions.length}; reviews=${reviewCount}; updatedAt=${snapshot.updatedAt ?? "not provided"}`);
  console.log("SNAPSHOT_STATE=valid");
}
