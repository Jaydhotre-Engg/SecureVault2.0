import hashlib
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base
from app.database import get_db
from app.dependencies.auth import get_current_user
from app.models.audit_log import AuditLog
from app.models.case import Case
from app.models.case_access import CaseAccess
from app.models.case_access_request import CaseAccessRequest
from app.models.custody_event import CustodyEvent
from app.models.evidence import Evidence
from app.models.notification import Notification
from app.models.user import User
from app.routers.case import (
    decide_case_access_request,
    list_pending_case_access_requests,
    request_case_access,
    router as case_router,
)
from app.routers.evidence import (
    _anchor_evidence_in_background,
    router as evidence_router,
)
from app.schemas.case_access_request import CaseAccessDecision, CaseAccessRequestCreate
from app.services.access_service import can_access_case, can_access_evidence
from app.services.custody_service import (
    create_custody_event,
    get_custody_events,
    verify_custody_chain,
)
from app.services.unified_verification_service import perform_unified_verification
from app.utils.migrations import run_migrations


class DummyClient:
    host = "127.0.0.1"


class DummyRequest:
    client = DummyClient()


class CaseAccessRequestTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.session = self.Session()

        self.admin = User(
            username="case_admin",
            email="case_admin@example.gov",
            password_hash="hash",
            role="ADMIN",
            is_active=True,
        )
        self.investigator = User(
            username="case_investigator",
            email="case_investigator@example.gov",
            password_hash="hash",
            role="INVESTIGATOR",
            is_active=True,
        )
        self.session.add_all([self.admin, self.investigator])
        self.session.commit()

        self.case = Case(
            case_number="CASE-2026-ACCESS",
            case_name="Access Request Test",
            status="OPEN",
            created_by=self.admin.id,
        )
        self.session.add(self.case)
        self.session.commit()
        self.evidence = Evidence(
            case_id=self.case.id,
            filename="access-test.txt",
            file_hash="a" * 64,
            file_size=10,
            storage_path="test-only",
            verification_status="PENDING",
            uploaded_by=self.admin.id,
        )
        self.session.add(self.evidence)
        self.session.commit()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def submit_request(self):
        return request_case_access(
            self.case.id,
            CaseAccessRequestCreate(reason="I am assigned to investigate this incident."),
            DummyRequest(),
            self.session,
            self.investigator,
        )

    def test_request_notifies_admin_and_records_request_in_custody(self):
        access_request = self.submit_request()

        self.assertEqual(access_request.status, "PENDING")
        self.assertFalse(can_access_case(self.session, self.investigator, self.case.id))
        self.assertFalse(can_access_evidence(self.session, self.investigator, self.evidence))
        self.assertEqual(
            self.session.query(CaseAccessRequest).filter_by(id=access_request.id).count(),
            1,
        )

        notification = self.session.query(Notification).filter_by(
            recipient_id=self.admin.id,
            notification_type="CASE_ACCESS_REQUEST",
        ).one()
        self.assertEqual(notification.related_case_id, self.case.id)
        self.assertIn(access_request.reason, notification.message)

        events = get_custody_events(self.session, self.evidence.id)
        self.assertEqual([event.event_type for event in events], ["CASE_ACCESS_REQUESTED"])
        self.assertEqual(verify_custody_chain(self.session, self.evidence.id)["status"], "VALID")
        self.assertEqual(
            self.session.query(AuditLog).filter_by(action="CASE_ACCESS_REQUESTED").count(),
            1,
        )

        with self.assertRaises(HTTPException) as duplicate:
            self.submit_request()
        self.assertEqual(duplicate.exception.status_code, 409)

    def test_admin_approval_grants_access_and_records_response_in_custody(self):
        access_request = self.submit_request()
        pending = list_pending_case_access_requests(self.session, self.admin)
        self.assertEqual([item.id for item in pending], [access_request.id])

        result = decide_case_access_request(
            access_request.id,
            CaseAccessDecision(
                decision="APPROVED",
                response="Approved for the assigned investigation.",
            ),
            DummyRequest(),
            self.session,
            self.admin,
        )

        self.assertEqual(result.status, "APPROVED")
        self.assertTrue(can_access_case(self.session, self.investigator, self.case.id))
        self.assertTrue(can_access_evidence(self.session, self.investigator, self.evidence))
        grant = self.session.query(CaseAccess).filter_by(
            case_id=self.case.id,
            user_id=self.investigator.id,
            status="ACTIVE",
        ).one()
        self.assertEqual(grant.granted_by, self.admin.id)

        events = get_custody_events(self.session, self.evidence.id)
        self.assertEqual(
            [event.event_type for event in events],
            ["CASE_ACCESS_REQUESTED", "CASE_ACCESS_APPROVED"],
        )
        self.assertIn("Approved for the assigned investigation.", events[-1].description)
        self.assertEqual(verify_custody_chain(self.session, self.evidence.id)["status"], "VALID")

        notification = self.session.query(Notification).filter_by(
            recipient_id=self.investigator.id,
            notification_type="CASE_ACCESS_DECISION",
        ).one()
        self.assertEqual(notification.related_case_id, self.case.id)
        self.assertIn("Approved for the assigned investigation.", notification.message)
        self.assertEqual(list_pending_case_access_requests(self.session, self.admin), [])

    def test_admin_rejection_keeps_case_access_blocked(self):
        access_request = self.submit_request()

        result = decide_case_access_request(
            access_request.id,
            CaseAccessDecision(
                decision="REJECTED",
                response="This case is outside your current assignment.",
            ),
            DummyRequest(),
            self.session,
            self.admin,
        )

        self.assertEqual(result.status, "REJECTED")
        self.assertFalse(can_access_case(self.session, self.investigator, self.case.id))
        self.assertFalse(can_access_evidence(self.session, self.investigator, self.evidence))
        self.assertEqual(
            self.session.query(CaseAccess).filter_by(
                case_id=self.case.id,
                user_id=self.investigator.id,
                status="ACTIVE",
            ).count(),
            0,
        )

        events = get_custody_events(self.session, self.evidence.id)
        self.assertEqual(events[-1].event_type, "CASE_ACCESS_REJECTED")
        self.assertEqual(verify_custody_chain(self.session, self.evidence.id)["status"], "VALID")

    def test_investigators_cannot_access_admin_request_endpoints(self):
        app = FastAPI()
        app.include_router(case_router, prefix="/cases")
        app.dependency_overrides[get_current_user] = lambda: self.investigator
        app.dependency_overrides[get_db] = lambda: self.session

        with TestClient(app) as client:
            pending_response = client.get("/cases/access-requests/pending")
            decision_response = client.post(
                "/cases/access-requests/1/decision",
                json={"decision": "APPROVED", "response": "Approved."},
            )

        self.assertEqual(pending_response.status_code, 403)
        self.assertEqual(decision_response.status_code, 403)

    def test_existing_notification_table_gets_case_link_migration(self):
        engine = create_engine("sqlite://")
        with engine.begin() as connection:
            connection.execute(text("CREATE TABLE cases (id INTEGER PRIMARY KEY)"))
            connection.execute(text(
                "CREATE TABLE notifications ("
                "id INTEGER PRIMARY KEY, recipient_id INTEGER NOT NULL, "
                "title VARCHAR NOT NULL, message VARCHAR NOT NULL, "
                "notification_type VARCHAR, related_evidence_id INTEGER, "
                "related_custody_event_id INTEGER, is_read BOOLEAN, created_at DATETIME)"
            ))

        run_migrations(engine)

        columns = {column["name"] for column in inspect(engine).get_columns("notifications")}
        self.assertIn("related_case_id", columns)
        engine.dispose()

    def test_existing_evidence_table_gets_anchor_status_migration(self):
        engine = create_engine("sqlite://")
        with engine.begin() as connection:
            connection.execute(text(
                "CREATE TABLE evidence ("
                "id INTEGER PRIMARY KEY, blockchain_tx VARCHAR, "
                "uploaded_by INTEGER, case_id INTEGER)"
            ))
            connection.execute(text(
                "INSERT INTO evidence (id, blockchain_tx) VALUES (1, '0xexisting')"
            ))

        run_migrations(engine)

        columns = {column["name"] for column in inspect(engine).get_columns("evidence")}
        with engine.connect() as connection:
            status = connection.execute(
                text("SELECT blockchain_status FROM evidence WHERE id = 1")
            ).scalar_one()
        self.assertIn("blockchain_status", columns)
        self.assertIn("blockchain_error", columns)
        self.assertEqual(status, "ANCHORED")
        engine.dispose()

    def test_background_anchor_updates_persisted_status(self):
        self.evidence.blockchain_status = "PENDING"
        registered_event = create_custody_event(
            db=self.session,
            evidence_id=self.evidence.id,
            event_type="REGISTERED",
            user_id=self.admin.id,
            description="Evidence uploaded and registered.",
        )
        self.session.commit()

        with (
            patch("app.routers.evidence.SessionLocal", self.Session),
            patch(
                "app.routers.evidence.anchor_evidence",
                return_value={"tx_hash": "0xconfirmed", "block_number": 99},
            ) as anchor,
        ):
            _anchor_evidence_in_background(
                self.evidence.id,
                self.admin.id,
                self.admin.username,
                "127.0.0.1",
            )

        self.session.refresh(self.evidence)
        anchor.assert_called_once_with(
            evidence_id=self.evidence.id,
            file_hash=self.evidence.file_hash,
            ipfs_cid=self.evidence.ipfs_cid,
            custody_hash=registered_event.event_hash,
        )
        self.assertEqual(self.evidence.blockchain_status, "ANCHORED")
        self.assertEqual(self.evidence.blockchain_tx, "0xconfirmed")
        self.assertEqual(
            self.session.query(AuditLog).filter_by(action="BLOCKCHAIN_ANCHORED").count(),
            1,
        )

    def test_background_anchor_failure_is_persisted_and_audited(self):
        self.evidence.blockchain_status = "PENDING"
        create_custody_event(
            db=self.session,
            evidence_id=self.evidence.id,
            event_type="REGISTERED",
            user_id=self.admin.id,
            description="Evidence uploaded and registered.",
        )
        self.session.commit()

        with (
            patch("app.routers.evidence.SessionLocal", self.Session),
            patch(
                "app.routers.evidence.anchor_evidence",
                side_effect=RuntimeError("test RPC unavailable"),
            ),
        ):
            _anchor_evidence_in_background(
                self.evidence.id,
                self.admin.id,
                self.admin.username,
                "127.0.0.1",
            )

        self.session.refresh(self.evidence)
        self.assertEqual(self.evidence.blockchain_status, "FAILED")
        self.assertEqual(self.evidence.blockchain_error, "test RPC unavailable")
        self.assertEqual(
            self.session.query(AuditLog).filter_by(action="BLOCKCHAIN_ANCHOR_FAILED").count(),
            1,
        )

    def test_upload_returns_pending_while_background_anchor_completes(self):
        app = FastAPI()
        app.include_router(evidence_router, prefix="/evidence")
        app.dependency_overrides[get_current_user] = lambda: self.admin

        def override_db():
            yield self.Session()

        app.dependency_overrides[get_db] = override_db
        with (
            patch("app.routers.evidence.SessionLocal", self.Session),
            patch("app.routers.evidence.encrypt_data", return_value=b"encrypted-payload"),
            patch("app.routers.evidence.upload_to_pinata", return_value="bafy-upload-test"),
            patch(
                "app.routers.evidence.anchor_evidence",
                return_value={"tx_hash": "0xupload-confirmed", "block_number": 100},
            ) as anchor,
            TestClient(app) as client,
        ):
            response = client.post(
                "/evidence/upload",
                data={"case_id": str(self.case.id)},
                files={"file": ("upload-test.txt", b"new evidence", "text/plain")},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["evidence"]["blockchain_status"], "PENDING")
        self.session.expire_all()
        stored_evidence = self.session.query(Evidence).filter_by(
            id=response.json()["evidence"]["id"]
        ).one()
        self.assertEqual(stored_evidence.blockchain_status, "ANCHORED")
        self.assertEqual(stored_evidence.blockchain_tx, "0xupload-confirmed")
        self.assertEqual(anchor.call_count, 1)

    def test_unified_verification_passes_all_four_layers_for_new_evidence(self):
        original_data = b"new evidence payload"
        self.evidence.file_hash = hashlib.sha256(original_data).hexdigest()
        self.evidence.ipfs_cid = "bafy-test-evidence"
        self.evidence.blockchain_tx = "0xconfirmed"
        registered_event = create_custody_event(
            db=self.session,
            evidence_id=self.evidence.id,
            event_type="REGISTERED",
            user_id=self.admin.id,
            description="Evidence uploaded and registered.",
        )
        self.session.commit()

        blockchain_result = {
            "onchain_exists": True,
            "blockchain_verified": True,
            "evidence_hash_match": True,
            "ipfs_cid_match": True,
            "custody_hash_match": True,
            "block_number": 123,
            "anchored_at": "2026-01-01T00:00:00+00:00",
            "anchored_by": "0xadmin",
            "mismatches": [],
        }
        with (
            patch(
                "app.services.unified_verification_service.download_from_ipfs",
                return_value=b"encrypted-evidence",
            ) as download_from_ipfs,
            patch(
                "app.services.unified_verification_service.decrypt_data",
                return_value=original_data,
            ),
            patch(
                "app.services.unified_verification_service.verify_evidence_onchain",
                return_value=blockchain_result,
            ) as verify_evidence_onchain,
        ):
            result = perform_unified_verification(self.session, self.evidence)

        self.assertEqual(download_from_ipfs.call_count, 2)
        verify_evidence_onchain.assert_called_once_with(
            evidence_id=self.evidence.id,
            file_hash=self.evidence.file_hash,
            ipfs_cid=self.evidence.ipfs_cid,
            current_custody_hash=registered_event.event_hash,
            blockchain_tx=self.evidence.blockchain_tx,
        )
        self.assertEqual(result["overall_status"], "FULLY_VERIFIED")
        self.assertEqual(result["file_integrity"]["status"], "VALID")
        self.assertEqual(result["ipfs"]["status"], "VALID")
        self.assertEqual(result["custody"]["status"], "VALID")
        self.assertEqual(result["blockchain"]["status"], "VERIFIED")


if __name__ == "__main__":
    unittest.main()
