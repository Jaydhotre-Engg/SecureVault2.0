import sys
import unittest
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base
from app.models.audit_log import AuditLog
from app.models.custody_event import CustodyEvent
from app.models.user import User
from app.routers.auth import register_user
from app.schemas.user import UserRegisterRequest
from app.services.auth_service import verify_password


class DummyClient:
    host = "127.0.0.1"


class DummyRequest:
    client = DummyClient()


class InvestigatorRegistrationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.session = sessionmaker(bind=self.engine)()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def test_registration_persists_investigator_and_hashes_password(self):
        password = "InvestigatorPass1!"
        request = UserRegisterRequest(
            username="new_investigator",
            email="investigator@example.gov",
            password=password,
        )

        user = register_user(request, DummyRequest(), self.session)

        stored_user = self.session.query(User).filter_by(username="new_investigator").one()
        self.assertEqual(stored_user.id, user.id)
        self.assertEqual(stored_user.role, "INVESTIGATOR")
        self.assertTrue(stored_user.is_active)
        self.assertNotEqual(stored_user.password_hash, password)
        self.assertTrue(verify_password(password, stored_user.password_hash))
        self.assertEqual(
            self.session.query(AuditLog).filter_by(action="USER_REGISTERED").count(),
            1,
        )

    def test_password_limits_match_bcrypt_byte_limit(self):
        accepted = UserRegisterRequest(
            username="valid_user",
            email="valid@example.gov",
            password="a" * 72,
        )
        self.assertEqual(len(accepted.password.encode("utf-8")), 72)

        with self.assertRaises(ValidationError):
            UserRegisterRequest(
                username="long_password",
                email="long@example.gov",
                password="a" * 73,
            )

        with self.assertRaises(ValidationError):
            UserRegisterRequest(
                username="unicode_password",
                email="unicode@example.gov",
                password="😀" * 19,
            )


if __name__ == "__main__":
    unittest.main()
