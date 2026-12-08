import sys
import unittest
import tempfile
from pathlib import Path

BACKEND_DIR = Path("D:/Pro_Projects/SecureVault/backend")
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, DB_PATH
from app.models.user import User
from app.models.case import Case
from app.models.evidence import Evidence
from app.models.notification import Notification
from app.services.notification_service import (
    create_notification,
    get_user_notifications,
    get_unread_count,
    mark_as_read,
    mark_all_as_read
)
from app.services.custody_service import create_custody_event


class NotificationServiceTest(unittest.TestCase):

    def setUp(self):
        self.temp_db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self.temp_db_path = Path(self.temp_db_file.name)
        self.temp_db_file.close()

        assert self.temp_db_path.resolve() != DB_PATH.resolve()

        self.engine = create_engine(
            f"sqlite:///{self.temp_db_path}",
            connect_args={"check_same_thread": False}
        )
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        self.db = self.Session()

        # Seed users
        self.user1 = User(id=1, username="alice", email="alice@securevault.local", password_hash="hash", role="INVESTIGATOR")
        self.user2 = User(id=2, username="bob", email="bob@securevault.local", password_hash="hash", role="INVESTIGATOR")
        self.db.add(self.user1)
        self.db.add(self.user2)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()
        if self.temp_db_path.exists():
            try:
                self.temp_db_path.unlink()
            except Exception:
                pass

    def test_notification_creation_and_retrieval(self):
        notif = create_notification(
            db=self.db,
            recipient_id=self.user1.id,
            title="Test Notification",
            message="This is a test message."
        )
        self.db.commit()

        notifs = get_user_notifications(self.db, self.user1.id)
        self.assertEqual(len(notifs), 1)
        self.assertEqual(notifs[0].title, "Test Notification")
        self.assertFalse(notifs[0].is_read)

        # Check unread count
        self.assertEqual(get_unread_count(self.db, self.user1.id), 1)

    def test_recipient_isolation(self):
        create_notification(
            db=self.db,
            recipient_id=self.user1.id,
            title="For Alice",
            message="Secret for Alice."
        )
        self.db.commit()

        alice_notifs = get_user_notifications(self.db, self.user1.id)
        bob_notifs = get_user_notifications(self.db, self.user2.id)

        self.assertEqual(len(alice_notifs), 1)
        self.assertEqual(len(bob_notifs), 0)

    def test_mark_as_read_and_mark_all_read(self):
        n1 = create_notification(db=self.db, recipient_id=self.user1.id, title="N1", message="M1")
        n2 = create_notification(db=self.db, recipient_id=self.user1.id, title="N2", message="M2")
        self.db.commit()

        self.assertEqual(get_unread_count(self.db, self.user1.id), 2)

        # Mark N1 read
        mark_as_read(self.db, n1.id, self.user1.id)
        self.assertEqual(get_unread_count(self.db, self.user1.id), 1)

        # Mark all read
        updated = mark_all_as_read(self.db, self.user1.id)
        self.assertEqual(updated, 1)
        self.assertEqual(get_unread_count(self.db, self.user1.id), 0)

    def test_custody_transfer_notification_integration(self):
        case = Case(id=1, case_number="CASE-2026-001", case_name="Test Case", description="Test", created_by=1)
        evidence = Evidence(id=1, case_id=1, filename="evidence.bin", file_hash="abc123hash", file_size=1024, storage_path="/vault/evidence.bin", uploaded_by=1)
        self.db.add(case)
        self.db.add(evidence)
        self.db.commit()

        event = create_custody_event(
            db=self.db,
            evidence_id=evidence.id,
            event_type="TRANSFERRED",
            user_id=self.user1.id,
            description="Transferred to bob",
            from_user_id=self.user1.id,
            to_user_id=self.user2.id
        )

        create_notification(
            db=self.db,
            recipient_id=self.user2.id,
            title="Evidence Custody Transferred",
            message=f"Evidence #{evidence.id} custody has been transferred to you by {self.user1.username}.",
            notification_type="CUSTODY_TRANSFER",
            related_evidence_id=evidence.id,
            related_custody_event_id=event.id
        )
        self.db.commit()

        bob_notifs = get_user_notifications(self.db, self.user2.id)
        self.assertEqual(len(bob_notifs), 1)
        self.assertEqual(bob_notifs[0].recipient_id, self.user2.id)
        self.assertEqual(bob_notifs[0].related_evidence_id, evidence.id)
        self.assertEqual(bob_notifs[0].related_custody_event_id, event.id)
        self.assertIn("alice", bob_notifs[0].message)


if __name__ == "__main__":
    unittest.main()
