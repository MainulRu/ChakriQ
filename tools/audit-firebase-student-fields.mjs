#!/usr/bin/env node
'use strict';

// Read-only Firestore schema audit. Node 18+. No dependencies.
// Auth: FIRESTORE_ACCESS_TOKEN="$(gcloud auth print-access-token)" node tools/audit-firebase-student-fields.mjs --project chakriq
// Optional: redirect stdout to a private JSON file. Never log HTTP bodies or document names.

import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const targets = Object.freeze([
  { category: 'Model Test', collection: 'modelTests', depth: 2 },
  { category: 'Model Test / Student Progress', collection: 'modelTestSessions', depth: 4 },
  { category: 'Model Test / Student History', collection: 'modelTestAttempts', depth: 4 },
  { category: 'Model Test / Student History', collection: 'modelTestAttemptSummaries', depth: 4 },
  { category: 'App Configuration', collection: 'appConfig', depth: 2 },
  { category: 'Student History / Progress', collection: 'practiceAttempts', depth: 4 },
  { category: 'Bookmark', collection: 'bookmarks', depth: 4 }
]);
const PAGE_SIZE = 300;
const MAX_PAGES = 1000;
const TYPE = {
  nullValue: 'null', booleanValue: 'boolean', integerValue: 'integer',
  doubleValue: 'double', timestampValue: 'timestamp', stringValue: 'string',
  bytesValue: 'bytes', referenceValue: 'reference', geoPointValue: 'geopoint',
  arrayValue: 'array', mapValue: 'map'
};
// Only code-reviewed schema identifiers may be printed. Unknown keys can be user data.
const SAFE_FIELDS = new Set(('title description name status type createdAt updatedAt publishedAt startAt endAt duration durationMinutes totalQuestions totalMarks passingMarks negativeMarks questions questionIds questionCount settings config enabled version key value order category subject subjectId chapterId topicId testId modelTestId userId uid attemptId sessionId score marks totalScore correct incorrect skipped unanswered accuracy percentage timeTaken timeSpent completedAt startedAt submittedAt lastUpdated lastAttemptAt lastQuestionId questionId bookmarkedAt isBookmarked progress answeredCount correctCount incorrectCount totalAttempts attemptsCount lastScore bestScore metadata options id label text index answer explanation result results summary paymentSettings free premium isActive isPublished isDraft isCompleted expiresAt').split(' '));
const validField = key => SAFE_FIELDS.has(key);
function fieldPath(parent, key) {
  return parent ? parent + '.' + key : key;
}
function addField(fields, path, type) {
  const item = fields[path] ||= { occurrences: 0, types: Object.create(null) };
  item.occurrences++;
  item.types[type] = (item.types[type] || 0) + 1;
}
function walk(fields, path, value, depth = 0) {
  if (depth > 32) throw new Error('FIELD_DEPTH_LIMIT');
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('INVALID_FIELD_VALUE');
  const keys = Object.keys(value);
  if (keys.length !== 1 || !TYPE[keys[0]]) throw new Error('UNKNOWN_FIELD_TYPE');
  const kind = keys[0], type = TYPE[kind];
  addField(fields, path, type);
  if (kind === 'mapValue') {
    const nested = value.mapValue?.fields || {};
    for (const [key, child] of Object.entries(nested)) {
      // Unknown map keys are aggregated without printing the key or its value.
      if (!validField(key)) { walk(fields, path + '.[redacted-key]', child, depth + 1); continue; }
      walk(fields, fieldPath(path, key), child, depth + 1);
    }
  } else if (kind === 'arrayValue') {
    for (const child of value.arrayValue?.values || []) walk(fields, path + '[]', child, depth + 1);
  }
}
function belongs(name, root, target) {
  if (!name.startsWith(root + '/')) return false;
  const parts = name.slice(root.length + 1).split('/');
  return parts.length === target.depth && parts[parts.length - 2] === target.collection &&
    (target.depth === 2 || parts[0] === 'users') && parts.every(Boolean);
}
function orderedFields(fields) {
  return Object.fromEntries(Object.entries(fields).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, item]) => [key, { occurrences: item.occurrences, types: Object.fromEntries(Object.entries(item.types).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) }]));
}
async function auditTarget({project, token, target, request = fetch}) {
  const root = 'projects/' + project + '/databases/(default)/documents';
  const endpoint = 'https://firestore.googleapis.com/v1/' + root + ':runQuery';
  const fields = Object.create(null);
  let cursor = null, pages = 0, scanned = 0, count = 0, excluded = 0;
  while (true) {
    if (++pages > MAX_PAGES) throw new Error('PAGE_LIMIT:' + target.collection);
    const query = {
      from: [{ collectionId: target.collection, allDescendants: target.depth > 2 }],
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: PAGE_SIZE
    };
    if (cursor) query.startAt = { values: [{ referenceValue: cursor }], before: false };
    const response = await request(endpoint, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ structuredQuery: query })
    });
    if (!response.ok) throw new Error('FIRESTORE_HTTP:' + target.collection + ':' + response.status);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('INVALID_RESPONSE:' + target.collection);
    let pageDocs = 0, last = null;
    for (const row of rows) {
      if (row.error) throw new Error('FIRESTORE_QUERY_ERROR:' + target.collection);
      if (!row.document) continue;
      const doc = row.document;
      if (typeof doc.name !== 'string' || (last && doc.name <= last) || (cursor && doc.name <= cursor)) throw new Error('INVALID_ORDER:' + target.collection);
      last = doc.name; pageDocs++; scanned++;
      if (!belongs(doc.name, root, target)) { excluded++; continue; }
      count++;
      for (const [key, value] of Object.entries(doc.fields || {})) {
        if (!validField(key)) { walk(fields, '[redacted-key]', value); continue; }
        walk(fields, key, value);
      }
    }
    if (pageDocs < PAGE_SIZE) break;
    if (!last || last === cursor) throw new Error('PAGINATION_STALLED:' + target.collection);
    cursor = last;
  }
  return { category: target.category, collection: target.collection, pathPattern: target.depth === 2 ? target.collection + '/{document}' : 'users/{uid}/' + target.collection + '/{document}', documentCount: count, excludedPathCount: excluded, fields: orderedFields(fields) };
}
async function main() {
  if (process.argv.includes('--self-test')) {
    const f = Object.create(null);
    walk(f, 'options', { arrayValue: { values: [{ stringValue: 'secret' }, { mapValue: { fields: { answer: { integerValue: '42' } } } }] } });
    walk(f, 'private', { mapValue: { fields: { 'private email@example.com': { stringValue: 'hidden' } } } });
    assert.equal(f['options[]'].occurrences, 2);
    assert.equal(f['options[].answer'].types.integer, 1);
    assert(!JSON.stringify(f).includes('secret'));
    assert(!JSON.stringify(f).includes('email@example.com'));
    walk(f, 'metadata', { mapValue: { fields: { secretUserKey: { mapValue: { fields: { score: { integerValue: '12' } } } } } } });
    assert(!JSON.stringify(f).includes('secretUserKey'));
    assert.equal(f['metadata.[redacted-key].score'].types.integer, 1);
    assert(!JSON.stringify(f).includes('42'));
    const root = 'projects/chakriq/databases/(default)/documents';
    assert(belongs(root + '/users/secret/bookmarks/doc', root, targets[6]));
    assert(!belongs(root + '/other/secret/bookmarks/doc', root, targets[6]));
    assert(!belongs(root + '/users/secret/bookmarks/doc/nested/doc', root, targets[6]));
    const target = targets[0];
    const request = async (_url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body.structuredQuery.from[0].collectionId, 'modelTests');
      assert(!body.structuredQuery.startAt);
      return { ok: true, json: async () => [{ document: { name: root + '/modelTests/private-id', fields: { title: { stringValue: 'private title' }, duration: { integerValue: '30' } } } }] };
    };
    const result = await auditTarget({ project: 'chakriq', token: 'fake', target, request });
    assert.equal(result.documentCount, 1);
    assert.equal(result.fields.title.types.string, 1);
    assert(!JSON.stringify(result).includes('private'));
    assert(!JSON.stringify(result).includes('30'));
    // Exercise the full-page cursor and terminal empty page.
    let calls = 0;
    const paged = async (_url, init) => {
      const q = JSON.parse(init.body).structuredQuery;
      calls++;
      if (calls === 1) {
        assert(!q.startAt);
        return { ok: true, json: async () => Array.from({length: PAGE_SIZE}, (_, i) => ({document: {name: root + '/modelTests/' + String(i).padStart(4,'0'), fields: {score: {integerValue: '1'}}}})) };
      }
      assert.equal(q.startAt.before, false);
      assert.equal(q.startAt.values[0].referenceValue, root + '/modelTests/0299');
      return { ok: true, json: async () => [] };
    };
    const p = await auditTarget({project:'chakriq',token:'fake',target,request:paged});
    assert.equal(p.documentCount, PAGE_SIZE);
    assert.equal(calls, 2);
    const failed = async () => ({ ok: false, status: 403, text: async () => 'secret error' });
    await assert.rejects(auditTarget({ project: 'chakriq', token: 'fake', target, request: failed }), /FIRESTORE_HTTP:modelTests:403/);
    console.log('Self-test passed.');
    return;
  }
  const i = process.argv.indexOf('--project');
  const project = process.argv[i + 1], token = process.env.FIRESTORE_ACCESS_TOKEN;
  if (i < 0 || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project || '') || !token) {
    throw new Error('Usage: FIRESTORE_ACCESS_TOKEN=<token> node tools/audit-firebase-student-fields.mjs --project <project-id>');
  }
  const collections = [];
  for (const target of targets) collections.push(await auditTarget({ project, token, target }));
  const report = { version: 1, source: 'Firestore read-only field audit', exportedAt: new Date().toISOString(), projectId: project, complete: true, privacy: 'No document IDs, user IDs, field values or error bodies are included. Only allowlisted schema names are shown; unknown field keys are aggregated as redacted-key.', collections };
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}
main().catch(error => {
  // Do not emit network exception text: it can contain sensitive request details.
  const message = error instanceof Error ? error.message : '';
  const safe = /^(?:FIELD_DEPTH_LIMIT|INVALID_FIELD_VALUE|UNKNOWN_FIELD_TYPE|PAGE_LIMIT:[A-Za-z]+|FIRESTORE_HTTP:[A-Za-z]+:[0-9]+|FIRESTORE_QUERY_ERROR:[A-Za-z]+|INVALID_RESPONSE:[A-Za-z]+|INVALID_ORDER:[A-Za-z]+|PAGINATION_STALLED:[A-Za-z]+|Usage:|Expected|Self-test)/.test(message);
  process.stderr.write((safe ? message : 'AUDIT_FAILED') + '\n');
  process.exitCode = 1;
});
