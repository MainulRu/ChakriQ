import pathlib
import re
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = ROOT / "services" / "api" / "src" / "index.ts"


def extract_sql(variable):
    source = WORKER.read_text(encoding="utf-8")
    marker = "INSERT INTO model_test_attempts" if variable == "insert" else "UPDATE model_test_sessions SET submitted_at"
    segment = source[source.index("async function saveD1ModelAttempt"):source.index("function modelResultFields")]
    candidates = re.findall(r'prepare\("([^"]+)"\)\.bind', segment)
    selected = next((sql for sql in candidates if marker in sql), None)
    if selected is None:
        raise AssertionError(f"Worker SQL not found: {marker}")
    return selected


def extract_mirror_sql():
    source = WORKER.read_text(encoding="utf-8")
    segment = source[source.index("async function mirrorFirebaseModelSessionToD1"):source.index("async function saveD1ModelAttempt")]
    candidates = re.findall(r'prepare\("([^"]+)"\)\.bind', segment)
    if len(candidates) != 1:
        raise AssertionError("Expected exactly one Firebase session mirror SQL statement")
    return candidates[0]


class ModelTestD1TransactionTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript("""
          CREATE TABLE model_test_sessions (
            uid TEXT NOT NULL, test_id TEXT NOT NULL, started_at TEXT,
            expires_at TEXT, submitted_at TEXT, session_json TEXT,
            PRIMARY KEY(uid, test_id)
          );
          CREATE TABLE model_test_attempts (
            uid TEXT NOT NULL, test_id TEXT NOT NULL, result_json TEXT NOT NULL,
            submitted_at TEXT NOT NULL, PRIMARY KEY(uid, test_id)
          );
          INSERT INTO model_test_sessions(uid,test_id,submitted_at)
          VALUES('student-1','test-1',NULL);
        """)
        self.insert = extract_sql("insert")
        self.update = extract_sql("update")
        self.mirror = extract_mirror_sql()

    def tearDown(self):
        self.db.close()

    def batch(self, timestamp):
        # SQLite transaction models D1 batch atomicity; statements are read
        # verbatim from the Worker to prevent the test drifting from its SQL.
        with self.db:
            inserted = self.db.execute(
                self.insert,
                ("student-1", "test-1", '{"score":1}', timestamp, "student-1", "test-1")
            ).rowcount
            updated = self.db.execute(
                self.update,
                (timestamp, "student-1", "test-1", "student-1", "test-1", timestamp)
            ).rowcount
        return inserted, updated

    def test_firebase_session_is_mirrored_to_d1(self):
        self.db.execute(
            "UPDATE model_test_sessions SET started_at=?,expires_at=?,session_json=?",
            ("old-start", "old-expiry", "{}")
        )
        self.db.commit()
        self.db.execute(
            self.mirror,
            ("student-1", "test-1", "new-start", "new-expiry",
             '{"testId":{"stringValue":"test-1"}}', "student-1", "test-1")
        )
        row = self.db.execute(
            "SELECT started_at,expires_at,session_json FROM model_test_sessions"
        ).fetchone()
        self.assertEqual(row[0:2], ("new-start", "new-expiry"))
        self.assertIn("test-1", row[2])

    def test_firebase_session_mirror_never_overwrites_existing_result(self):
        self.db.execute(
            "INSERT INTO model_test_attempts VALUES('student-1','test-1','{}','submitted')"
        )
        self.db.commit()
        self.db.execute(
            "UPDATE model_test_sessions SET started_at='old-start',expires_at='old-expiry'"
        )
        self.db.commit()
        self.db.execute(
            self.mirror,
            ("student-1", "test-1", "new-start", "new-expiry",
             '{"testId":{"stringValue":"test-1"}}', "student-1", "test-1")
        )
        row = self.db.execute(
            "SELECT started_at,expires_at FROM model_test_sessions"
        ).fetchone()
        self.assertEqual(row, ("old-start", "old-expiry"))

    def test_first_submission_persists_result_and_closes_session(self):
        self.assertEqual(self.batch("2026-12-28T10:00:00Z"), (1, 1))
        self.assertEqual(self.db.execute("SELECT count(*) FROM model_test_attempts").fetchone()[0], 1)
        self.assertEqual(self.db.execute("SELECT submitted_at FROM model_test_sessions").fetchone()[0],
                         "2026-12-28T10:00:00Z")

    def test_duplicate_submission_is_rejected_without_new_result(self):
        self.assertEqual(self.batch("2026-12-28T10:00:00Z"), (1, 1))
        self.assertEqual(self.batch("2026-12-28T10:01:00Z"), (0, 0))
        self.assertEqual(self.db.execute("SELECT count(*) FROM model_test_attempts").fetchone()[0], 1)

    def test_missing_or_already_submitted_session_cannot_create_result(self):
        self.db.execute("UPDATE model_test_sessions SET submitted_at='earlier'")
        self.db.commit()
        self.assertEqual(self.batch("2026-12-28T10:02:00Z"), (0, 0))
        self.assertEqual(self.db.execute("SELECT count(*) FROM model_test_attempts").fetchone()[0], 0)

    def test_sql_failure_rolls_back_both_statements(self):
        with self.assertRaises(sqlite3.IntegrityError):
            with self.db:
                self.db.execute(
                    self.insert,
                    ("student-1", "test-1", '{"score":1}', "2026-12-28T10:03:00Z",
                     "student-1", "test-1")
                )
                # Execute both Worker statements, then force a later SQL error.
                self.db.execute(
                    self.update,
                    ("2026-12-28T10:03:00Z", "student-1", "test-1",
                     "student-1", "test-1", "2026-12-28T10:03:00Z")
                )
                self.db.execute(
                    "INSERT INTO model_test_attempts(uid,test_id,result_json,submitted_at) VALUES(?,?,?,?)",
                    ("student-1", "test-1", '{"score":2}', "2026-12-28T10:03:01Z")
                )
        self.assertEqual(self.db.execute("SELECT count(*) FROM model_test_attempts").fetchone()[0], 0)
        self.assertIsNone(self.db.execute("SELECT submitted_at FROM model_test_sessions").fetchone()[0])


class FirebasePrimaryStudentReadTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = WORKER.read_text(encoding="utf-8")

    def function_body(self, name, next_name):
        start = self.source.index(f"async function {name}(")
        end = self.source.index(f"\nasync function {next_name}(", start)
        return self.source[start:end]

    def test_practice_history_reads_firebase_before_d1_fallback(self):
        body = self.function_body("practiceHistoryRequest", "recoverStudentProgressRequest")
        self.assertIn('firestoreListDocuments(env,"users/"+encodeURIComponent(who.uid)+"/practiceAttempts"', body)
        self.assertIn("isFirestoreAvailabilityError(error)", body)
        self.assertIn("FROM mcq_practice_attempts WHERE uid=?", body)
        self.assertIn('historyStore="firebase"', body)
        self.assertIn('historyStore="cloudflare"', body)

    def test_student_progress_reads_firebase_before_d1_fallback(self):
        body = self.function_body("studentProgressRequest", "studentBookmarksRequest")
        self.assertIn('firestoreListDocuments(env,"users/"+encodeURIComponent(who.uid)+"/practiceAttempts"', body)
        self.assertIn("isFirestoreAvailabilityError(error)", body)
        self.assertIn("FROM mcq_practice_attempts WHERE uid=?", body)
        self.assertIn('progressStore="firebase"', body)
        self.assertIn('progressStore="cloudflare-d1"', body)

    def test_bookmarks_use_firebase_primary_and_d1_fallback(self):
        body = self.function_body("studentBookmarksRequest", "questionAnswerKeyRequest")
        self.assertIn("firestoreListDocuments(env,path,1000)", body)
        self.assertIn("const existing=await firestoreGet(env,docPath)", body)
        self.assertIn('method:"DELETE"', body)
        self.assertIn("FROM student_bookmarks WHERE uid=? AND is_saved=1", body)
        self.assertIn('bookmarkStore:"firebase"', body)
        self.assertIn('bookmarkStore:"cloudflare-d1"', body)

    def test_firestore_collection_reader_paginates_and_normalizes_timestamps(self):
        start = self.source.index("async function firestoreListDocuments(")
        end = self.source.index("\nfunction mapPracticeAttemptDocument(", start)
        helper = self.source[start:end]
        self.assertIn("nextPageToken", helper)
        self.assertIn("pageSize=", helper)
        self.assertIn("timestampValue", helper)


    def test_payment_policy_supports_nested_and_root_level_firestore_fields(self):
        start = self.source.index("async function featurePolicy(")
        end = self.source.index("\\nasync function consumeFreeMcq(", start)
        body = self.source[start:end]
        self.assertIn("nested[key]??root[key]", body)
        self.assertIn('field("dailyMcqLimit")', body)
        self.assertIn('field("freeTestIds")', body)

if __name__ == "__main__":
    unittest.main()
