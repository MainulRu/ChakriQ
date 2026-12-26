# Source mapping and real dry run
Run from repo root: node database/universal/run-dry.mjs . database/universal/output
Run tests: node --test database/universal/*.test.mjs
No database writes. Output files are generated locally; do not commit question output. BCS taxonomy is resolved per file; unknown subject labels remain null for review. Bangla chapter/topic labels are source metadata only, not canonical IDs. No chapter/topic IDs assigned without verified catalog mapping. Exact duplicate matching only; no fuzzy matching. Review conflicts are not merged. Exam references from Bangla remain raw labels until validated.
