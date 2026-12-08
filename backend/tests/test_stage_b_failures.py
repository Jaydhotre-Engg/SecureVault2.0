"""
Stage B Isolated Test Harness - Blockchain Failure Modes
Simulates:
1. Revert on chain (receipt.status != 1)
2. Gas estimation error / insufficient balance
3. RPC Connection error / Timeout

CRITICAL SAFETY ASSERTION:
Runs against a fresh temporary SQLite database with mock Web3.
"""

import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

BACKEND_DIR = Path("D:/Pro_Projects/SecureVault/backend")
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, DB_PATH
from app.models.audit_log import AuditLog
from app.models.user import User
from app.models.case import Case
from app.models.evidence import Evidence
from app.routers.evidence import _anchor_evidence_in_background
from app.services.custody_service import create_custody_event
from app.services.blockchain_service import anchor_evidence


class StageBBlockchainFailureModesTest(unittest.TestCase):

    def setUp(self):
        self.temp_db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self.temp_db_path = Path(self.temp_db_file.name)
        self.temp_db_file.close()

        assert self.temp_db_path.resolve() != DB_PATH.resolve(), "FATAL: Colliding with real DB!"

        self.engine = create_engine(
            f"sqlite:///{self.temp_db_path}",
            connect_args={"check_same_thread": False}
        )
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        self.db = self.Session()

        self.user = User(
            id=1,
            username="investigator_test",
            email="test@securevault.local",
            password_hash="fake_hash",
            role="INVESTIGATOR"
        )
        self.case = Case(
            id=1,
            case_number="CASE-2026-TEST",
            case_name="Synthetic Test Case",
            description="Isolated testing",
            status="OPEN",
            created_by=1
        )
        self.db.add(self.user)
        self.db.add(self.case)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()
        if self.temp_db_path.exists():
            try:
                self.temp_db_path.unlink()
            except Exception:
                pass

    def test_insufficient_gas_funds_failure(self):
        """Verify RuntimeError is raised when wallet balance is below minimum threshold."""
        mock_w3 = MagicMock()
        mock_w3.is_connected.return_value = True
        mock_w3.eth.chain_id = 11155111
        mock_w3.eth.get_balance.return_value = 1000 # 1000 Wei < 0.0005 ETH
        mock_w3.to_wei.side_effect = lambda val, unit: int(val * 1e18)
        mock_w3.from_wei.side_effect = lambda val, unit: val / 1e18
        mock_contract = MagicMock()
        mock_contract.functions.evidenceExists.return_value.call.return_value = False

        with patch("app.services.blockchain_service.get_web3_provider", return_value=mock_w3), \
             patch("app.services.blockchain_service.get_contract_instance", return_value=mock_contract), \
             patch("app.services.blockchain_service.get_blockchain_config", return_value={
                 "rpc_url": "https://fake.sepolia.rpc",
                 "chain_id": 11155111,
                 "private_key": "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
                 "contract_address": "0x077fb985120D5f73e6CbFf3BCE223f15FD859548"
             }):
            with self.assertRaises(RuntimeError) as ctx:
                anchor_evidence(
                    evidence_id=1,
                    file_hash="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                    ipfs_cid="QmTest123",
                    custody_hash="deadbeef" * 8
                )
            self.assertIn("Insufficient Sepolia ETH balance", str(ctx.exception))
            print("\n[FAILURE MODE TEST 1: Insufficient Balance] Correctly raised RuntimeError.")

    def test_transaction_revert_failure(self):
        """Verify RuntimeError is raised when transaction reverts on-chain (receipt.status == 0)."""
        mock_w3 = MagicMock()
        mock_w3.is_connected.return_value = True
        mock_w3.eth.chain_id = 11155111
        mock_w3.eth.get_balance.return_value = int(1e18) # 1 ETH
        mock_w3.to_wei.side_effect = lambda val, unit: int(val * 1e18) if unit == "ether" else int(val * 1e9)
        mock_w3.from_wei.side_effect = lambda val, unit: val / 1e18
        mock_w3.eth.get_transaction_count.return_value = 5
        mock_w3.eth.get_block.return_value = {"baseFeePerGas": int(10e9)}
        mock_w3.eth.max_priority_fee = int(2.5e9)
        mock_w3.eth.estimate_gas.return_value = 150000

        mock_tx_hash = MagicMock()
        mock_tx_hash.to_0x_hex.return_value = "0xrevertedtxhash12345"
        mock_w3.eth.send_raw_transaction.return_value = mock_tx_hash

        # Receipt with status = 0 (reverted)
        mock_receipt = MagicMock()
        mock_receipt.status = 0
        mock_receipt.blockNumber = 555555
        mock_w3.eth.wait_for_transaction_receipt.return_value = mock_receipt

        mock_contract = MagicMock()
        mock_contract.functions.evidenceExists.return_value.call.return_value = False
        mock_contract.functions.anchorEvidence.return_value.build_transaction.return_value = {
            "to": "0x077fb985120D5f73e6CbFf3BCE223f15FD859548",
            "data": "0x1234",
            "from": "0xFCAd0B19bB29D4674531d6f115237E16AfCE377c",
            "nonce": 5,
            "maxFeePerGas": int(32.5e9),
            "maxPriorityFeePerGas": int(2.5e9),
            "chainId": 11155111,
            "type": 2
        }

        with patch("app.services.blockchain_service.get_web3_provider", return_value=mock_w3), \
             patch("app.services.blockchain_service.get_contract_instance", return_value=mock_contract), \
             patch("app.services.blockchain_service.get_blockchain_config", return_value={
                 "rpc_url": "https://fake.sepolia.rpc",
                 "chain_id": 11155111,
                 "private_key": "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
                 "contract_address": "0x077fb985120D5f73e6CbFf3BCE223f15FD859548"
             }):
            with self.assertRaises(RuntimeError) as ctx:
                anchor_evidence(
                    evidence_id=1,
                    file_hash="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                    ipfs_cid="QmTest123",
                    custody_hash="deadbeef" * 8
                )
            self.assertIn("failed or reverted", str(ctx.exception))
            print("[FAILURE MODE TEST 2: Transaction Reverted] Correctly caught receipt.status == 0.")

    def test_background_anchor_failure_preserves_evidence_and_custody(self):
        evidence = Evidence(
            id=202,
            case_id=self.case.id,
            filename="suspect_drive.raw",
            file_hash="abc123hash",
            file_size=2048,
            storage_path="vault/suspect_drive.raw",
            ipfs_cid="QmPinata123",
            verification_status="PENDING",
            uploaded_by=self.user.id,
            blockchain_status="PENDING",
        )
        self.db.add(evidence)
        self.db.commit()

        create_custody_event(
            db=self.db,
            evidence_id=evidence.id,
            event_type="REGISTERED",
            user_id=self.user.id,
            description="Initial upload"
        )
        self.db.commit()

        with (
            patch("app.routers.evidence.SessionLocal", self.Session),
            patch(
                "app.routers.evidence.anchor_evidence",
                side_effect=RuntimeError("Insufficient Sepolia ETH balance."),
            ),
        ):
            _anchor_evidence_in_background(
                evidence.id,
                self.user.id,
                self.user.username,
                "127.0.0.1",
            )

        self.db.expire_all()
        persisted_evidence = self.db.query(Evidence).filter(Evidence.id == 202).first()
        self.assertIsNotNone(persisted_evidence)
        self.assertEqual(persisted_evidence.verification_status, "PENDING")
        self.assertEqual(persisted_evidence.blockchain_status, "FAILED")
        self.assertIn("Insufficient Sepolia ETH", persisted_evidence.blockchain_error)
        self.assertIsNone(persisted_evidence.blockchain_tx)
        self.assertEqual(
            self.db.query(AuditLog)
            .filter_by(action="BLOCKCHAIN_ANCHOR_FAILED", resource_id=evidence.id)
            .count(),
            1,
        )


if __name__ == "__main__":
    unittest.main()
