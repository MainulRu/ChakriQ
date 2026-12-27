export type UniversalGitHubStatusItem = {
  id: string;
  source_refs_json: string;
  question_status: "draft" | "review" | "published" | "deleted";
  version: number;
  source_updated_at: string;
};

type SourceRef = { examSlug?: string; questionNumber?: string };
const sourceKey = (value: any) => String(value?.exam_slug || "") + "|" + String(value?.question_number ?? "");
const refKey = (ref: SourceRef) => String(ref?.examSlug || "") + "|" + String(ref?.questionNumber || "");

export function applyUniversalGitHubStatus(dataset: any, items: UniversalGitHubStatusItem[]) {
  if (!dataset || !Array.isArray(dataset.questions)) throw new Error("Canonical GitHub JSON questions array is missing");
  const byKey = new Map<string, UniversalGitHubStatusItem[]>();
  const refsById = new Map<string, SourceRef[]>();
  for (const item of items) {
    let refs: SourceRef[] = [];
    try { const parsed = JSON.parse(item.source_refs_json || "[]"); if (Array.isArray(parsed)) refs = parsed; } catch {}
    refsById.set(item.id, refs);
    for (const ref of refs) {
      const key = refKey(ref);
      if (!ref.examSlug || !ref.questionNumber) continue;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key)!.push(item);
    }
  }
  const winnerByKey = new Map<string, UniversalGitHubStatusItem>();
  for (const [key, candidates] of byKey) {
    const ordered = [...candidates].sort((a, b) =>
      String(a.source_updated_at || "").localeCompare(String(b.source_updated_at || "")) ||
      Number(a.version) - Number(b.version) ||
      String(a.id).localeCompare(String(b.id))
    );
    winnerByKey.set(key, ordered[ordered.length - 1]);
  }
  const foundKeys = new Set<string>(), kept: any[] = [];
  const appliedIds = new Set<string>(), conflictIds = new Set<string>();
  const removedByExam = new Map<string, number>();
  let changed = false;
  for (const question of dataset.questions) {
    const key = sourceKey(question), winner = winnerByKey.get(key);
    if (!winner) { kept.push(question); continue; }
    foundKeys.add(key);
    if (winner.question_status === "deleted") {
      const examSlug = String(question.exam_slug || "");
      removedByExam.set(examSlug, (removedByExam.get(examSlug) || 0) + 1);
      changed = true;
      continue;
    }
    if (question.status !== winner.question_status) { question.status = winner.question_status; changed = true; }
    kept.push(question);
  }
  for (const item of items) {
    const refs = refsById.get(item.id) || [];
    const found = refs.some(ref => foundKeys.has(refKey(ref)));
    if (found || (item.question_status === "deleted" && refs.length > 0)) {
      // Older queue entries for the same source reference are superseded by the newest version.
      for (const ref of refs) {
        const candidates = byKey.get(refKey(ref)) || [];
        if (candidates.length) for (const candidate of candidates) appliedIds.add(candidate.id);
      }
    } else conflictIds.add(item.id);
  }
  if (changed) {
    dataset.questions = kept;
    if (dataset.metadata && typeof dataset.metadata === "object") dataset.metadata.total_questions = kept.length;
    if (Array.isArray(dataset.exams)) {
      for (const exam of dataset.exams) {
        const removed = removedByExam.get(String(exam.slug || "")) || 0;
        if (removed > 0 && Number.isFinite(Number(exam.actual_questions))) {
          exam.actual_questions = Math.max(0, Number(exam.actual_questions) - removed);
        }
      }
    }
  }
  return { appliedIds, conflictIds, changed };
}

export async function canonicalBcsQuestionId(row: any): Promise<string> {
  const normalize = (value: any) => String(value ?? "").normalize("NFKC").trim().replace(/\\s+/g, " ").toLowerCase();
  const question = normalize(row?.question);
  const images = (Array.isArray(row?.question_image_paths) ? row.question_image_paths : []).map(normalize).filter(Boolean).sort();
  const options = ["A", "B", "C", "D"].map(key => normalize(row?.["option_" + key.toLowerCase()])).sort();
  if ((!question && !images.length) || options.some(value => !value)) throw new Error("INVALID_CANONICAL_BCS_QUESTION");
  const identity = JSON.stringify([question || { imageOnly: images }, options]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  const hex = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
  return "q_" + hex;
}
