# Universal Question Database v1
Development only. Run: node --test database/universal/import.test.mjs
The pure importer performs in-memory dry runs; it does not write Firestore, D1 or source files.
Identity: normalized question + unordered four options; correct option text checked separately. Not fuzzy matching. IDs are SHA-256 content fingerprints prefixed q_. Existing production IDs are not migrated.
Call adapt(row,{type,file}) then map canonical subjectId, chapterIds, topicIds and examHistory explicitly. BCS taxonomy IDs are not Home IDs. Source IDs remain in sourceRefs.
Invalid or missing subject records go to review. Answer or subject conflicts never overwrite existing records. Existing questions retain text, options, answer and explanation. Chapter/topic/exam/source links are additive.
Not yet a persistence adapter, Admin integration, source-specific CSV parser, fuzzy candidate search, or migration. Review candidates must be stored and resolved by a future authorized persistence layer. Test against real source files before deployment.
