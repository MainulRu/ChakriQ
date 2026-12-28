export type UniversalGitHubStatusItem = {
  id: string;
  source_refs_json: string;
  question_status: "draft" | "review" | "published" | "deleted";
  version: number;
  source_updated_at: string;
};

type SourceRef = { institutionId?: string; examId?: string; examSlug?: string; sourceId?: string; questionNumber?: string };
const sourceKey = (value: any) => sourceRefKey({
  institutionId: value?.institutionId,
  examId: value?.examId,
  examSlug: value?.exam_slug,
  sourceId: value?.sourceId,
  questionNumber: value?.question_number
});
const sourceRefKey = (ref: SourceRef) => {
  const institutionId = String(ref?.institutionId || "").trim();
  const examId = String(ref?.examId || "").trim();
  const examSlug = String(ref?.examSlug || "").trim();
  const sourceId = String(ref?.sourceId || "").trim();
  const questionNumber = String(ref?.questionNumber || "").trim();
  if (institutionId && examId && sourceId) return "institution|" + institutionId + "|exam|" + examId + "|source|" + sourceId;
  if (examId && sourceId) return "exam|" + examId + "|source|" + sourceId;
  if (examSlug && (sourceId || questionNumber)) return "slug|" + examSlug + "|question|" + (sourceId || questionNumber);
  if (institutionId && examSlug && questionNumber) return "institution|" + institutionId + "|slug|" + examSlug + "|question|" + questionNumber;
  return "";
};
const universalRecordRefs = (record: any): SourceRef[] => {
  const payload = record?.payload || {};
  const refs = [...(Array.isArray(payload.sourceRefs) ? payload.sourceRefs : []), ...(Array.isArray(payload.examHistory) ? payload.examHistory : [])];
  return refs.map((ref: any) => ({
    institutionId: String(ref?.institutionId || ref?.institution_id || ""),
    examId: String(ref?.examId || ref?.exam_id || ref?.exam?.id || ""),
    examSlug: String(ref?.examSlug || ref?.exam_slug || ref?.exam?.slug || ref?.slug || ""),
    sourceId: String(ref?.sourceId || ref?.source_id || ""),
    questionNumber: String(ref?.questionNumber ?? ref?.question_number ?? ref?.sourceMetadata?.sourceQuestionNumber ?? "")
  })).filter((ref: SourceRef) => Boolean(sourceRefKey(ref)));
};

export function applyUniversalGitHubStatus(dataset: any, items: UniversalGitHubStatusItem[]) {
  if (!dataset || !Array.isArray(dataset.questions)) throw new Error("Canonical GitHub JSON questions array is missing");
  const snapshot = dataset.questions.some((record: any) => record && typeof record === "object" && record.payload && typeof record.payload === "object");
  const byKey = new Map<string, UniversalGitHubStatusItem[]>(), refsById = new Map<string, SourceRef[]>();
  for (const item of items) {
    let refs: SourceRef[] = [];
    try { const parsed = JSON.parse(item.source_refs_json || "[]"); if (Array.isArray(parsed)) refs = parsed; } catch {}
    refsById.set(item.id, refs);
    for (const ref of refs) {
      const key = sourceRefKey(ref);
      if (!key) continue;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key)!.push(item);
    }
  }
  const winnerByKey = new Map<string, UniversalGitHubStatusItem>();
  for (const [key, candidates] of byKey) {
    const ordered = [...candidates].sort((a, b) =>
      String(a.source_updated_at || "").localeCompare(String(b.source_updated_at || "")) ||
      Number(a.version) - Number(b.version) || String(a.id).localeCompare(String(b.id))
    );
    winnerByKey.set(key, ordered[ordered.length - 1]);
  }
  const foundKeys = new Set<string>(), kept: any[] = [], appliedIds = new Set<string>(), conflictIds = new Set<string>();
  const removedByExam = new Map<string, number>();
  let changed = false;
  for (const question of dataset.questions) {
    const refs = snapshot ? universalRecordRefs(question) : [{
      examSlug: String(question?.exam_slug || ""),
      questionNumber: String(question?.question_number ?? "")
    }];
    const keys = refs.map(sourceRefKey).filter(Boolean);
    const winners = keys.map(key => winnerByKey.get(key)).filter(Boolean) as UniversalGitHubStatusItem[];
    if (!winners.length) { kept.push(question); continue; }
    for (const key of keys) if (winnerByKey.has(key)) foundKeys.add(key);
    const winner = [...winners].sort((a, b) =>
      String(a.source_updated_at || "").localeCompare(String(b.source_updated_at || "")) ||
      Number(a.version) - Number(b.version) || String(a.id).localeCompare(String(b.id))
    )[winners.length - 1];
    if (winner.question_status === "deleted") {
      if (!snapshot) {
        const examSlug = String(question.exam_slug || "");
        removedByExam.set(examSlug, (removedByExam.get(examSlug) || 0) + 1);
      }
      changed = true;
      continue;
    }
    if (snapshot) {
      if (question.status !== winner.question_status) { question.status = winner.question_status; changed = true; }
      if (question.payload.status !== winner.question_status) { question.payload.status = winner.question_status; changed = true; }
    } else if (question.status !== winner.question_status) {
      question.status = winner.question_status; changed = true;
    }
    kept.push(question);
  }
  for (const item of items) {
    const refs = refsById.get(item.id) || [];
    const found = refs.some(ref => foundKeys.has(sourceRefKey(ref)));
    if (found || (item.question_status === "deleted" && refs.length > 0)) {
      for (const ref of refs) {
        const candidates = byKey.get(sourceRefKey(ref)) || [];
        if (candidates.length) for (const candidate of candidates) appliedIds.add(candidate.id);
      }
    } else conflictIds.add(item.id);
  }
  if (changed) {
    dataset.questions = kept;
    if (snapshot) {
      dataset.uniqueQuestions = kept.length;
      if (typeof dataset.reviewCount === "number") dataset.reviewCount = kept.filter((record: any) => record.status === "review").length;
    } else {
      if (dataset.metadata && typeof dataset.metadata === "object") dataset.metadata.total_questions = kept.length;
      if (Array.isArray(dataset.exams)) for (const exam of dataset.exams) {
        const removed = removedByExam.get(String(exam.slug || "")) || 0;
        if (removed > 0 && Number.isFinite(Number(exam.actual_questions))) exam.actual_questions = Math.max(0, Number(exam.actual_questions) - removed);
      }
    }
  }
  return { appliedIds, conflictIds, changed };
}

export async function canonicalBcsQuestionId(row: any): Promise<string> {
  const normalize = (value: any) => String(value ?? "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  const question = normalize(row?.question);
  const images = (Array.isArray(row?.question_image_paths) ? row.question_image_paths : []).map(normalize).filter(Boolean).sort();
  const options = ["A", "B", "C", "D"].map(key => normalize(row?.["option_" + key.toLowerCase()])).sort();
  if ((!question && !images.length) || options.some(value => !value)) throw new Error("INVALID_CANONICAL_BCS_QUESTION");
  const identity = JSON.stringify([question || { imageOnly: images }, options]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  const hex = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
  return "q_" + hex;
}
