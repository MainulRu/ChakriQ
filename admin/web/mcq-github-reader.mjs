// Staged read-only GitHub MCQ reader. Not connected to production UI.
// The snapshot contains drafts; return published records only and never persist raw data.
export const MCQ_SNAPSHOT_URL = "https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_admin_questions.json";

export function selectPublished(snapshot) {
  if (snapshot?.schemaVersion !== 1 || !Array.isArray(snapshot.questions)) {
    throw new Error("Unsupported or invalid MCQ snapshot");
  }
  const seen = new Set();
  const items = [];
  for (const record of snapshot.questions) {
    if (!record || typeof record.id !== "string" || !record.id || seen.has(record.id) ||
        typeof record.deleted !== "boolean" ||
        !["draft", "review", "published"].includes(record.status)) {
      throw new Error("Invalid or duplicate MCQ record");
    }
    seen.add(record.id);
    if (record.deleted || record.status !== "published") continue;
    if (!record.payload || typeof record.payload !== "object" || record.payload.id !== record.id) {
      throw new Error("Invalid published MCQ payload");
    }
    items.push({id: record.id, status: "published", payload: record.payload});
  }
  return items;
}

export function createGitHubPublishedReader(fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== "function") throw new Error("Fetch unavailable");
  let pending = null;
  return function readPublished() {
    if (pending) return pending;
    const request = (async () => {
      const response = await fetchImpl(MCQ_SNAPSHOT_URL, {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        headers: {Accept: "application/json"}
      });
      if (!response.ok) throw new Error("GitHub MCQ snapshot HTTP " + response.status);
      return selectPublished(await response.json());
    })();
    pending = request;
    const clear = () => { if (pending === request) pending = null; };
    request.then(clear, clear);
    return request;
  };
}
