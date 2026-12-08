import unittest
from unittest.mock import MagicMock, patch

from hexbytes import HexBytes

from app.services.blockchain_service import anchor_evidence, recover_existing_anchor


class ExistingBlockchainAnchorRecoveryTests(unittest.TestCase):
    evidence_id = 42
    file_hash = "a" * 64
    ipfs_cid = "bafy-test-cid"
    custody_hash = "c" * 64
    transaction_hash = HexBytes("0x" + "d" * 64)

    def setUp(self):
        self.web3 = MagicMock()
        self.web3.is_connected.return_value = True
        self.web3.eth.chain_id = 11155111
        receipt = MagicMock()
        receipt.status = 1
        receipt.blockNumber = 123
        receipt.gasUsed = 456
        self.web3.eth.get_transaction_receipt.return_value = receipt

        self.contract = MagicMock()
        self.contract.functions.evidenceExists.return_value.call.return_value = True
        self.contract.functions.getEvidenceProof.return_value.call.return_value = (
            self.evidence_id,
            self.file_hash,
            self.ipfs_cid,
            self.custody_hash,
            1,
            "0x" + "1" * 40,
            True
        )
        self.contract.events.EvidenceAnchored.return_value.get_logs.return_value = [
            {
                "args": {
                    "evidenceId": self.evidence_id,
                    "evidenceHash": self.file_hash,
                    "ipfsCid": self.ipfs_cid,
                    "custodyHash": self.custody_hash
                },
                "transactionHash": self.transaction_hash
            }
        ]
        self.config = {
            "rpc_url": "https://rpc.example.invalid",
            "chain_id": 11155111,
            "contract_address": "0x" + "2" * 40
        }

    def recover(self):
        with patch(
            "app.services.blockchain_service.get_blockchain_config",
            return_value=self.config
        ), patch(
            "app.services.blockchain_service.get_web3_provider",
            return_value=self.web3
        ), patch(
            "app.services.blockchain_service.get_contract_instance",
            return_value=self.contract
        ):
            return recover_existing_anchor(
                self.evidence_id,
                self.file_hash,
                self.ipfs_cid,
                self.custody_hash
            )

    def test_recovers_matching_transaction_without_submitting_a_transaction(self):
        result = self.recover()

        self.assertEqual(result["tx_hash"], self.transaction_hash.to_0x_hex())
        self.assertEqual(result["block_number"], 123)
        self.web3.eth.send_raw_transaction.assert_not_called()

    def test_refuses_to_attach_a_transaction_when_proof_does_not_match(self):
        self.contract.functions.getEvidenceProof.return_value.call.return_value = (
            self.evidence_id,
            "different-hash",
            self.ipfs_cid,
            self.custody_hash,
            1,
            "0x" + "1" * 40,
            True
        )

        with self.assertRaisesRegex(ValueError, "does not match"):
            self.recover()

        self.contract.events.EvidenceAnchored.return_value.get_logs.assert_not_called()
        self.web3.eth.send_raw_transaction.assert_not_called()

    def test_reports_when_no_existing_onchain_anchor_is_found(self):
        self.contract.functions.evidenceExists.return_value.call.return_value = False

        with self.assertRaisesRegex(LookupError, "No existing on-chain anchor"):
            self.recover()

        self.web3.eth.send_raw_transaction.assert_not_called()

    def test_existing_anchor_is_recovered_before_wallet_funding_is_required(self):
        recovered = {
            "tx_hash": self.transaction_hash.to_0x_hex(),
            "block_number": 123,
            "gas_used": 456,
            "contract_address": self.config["contract_address"],
            "status": "CONFIRMED"
        }
        config_without_signer = {**self.config, "private_key": ""}
        with patch(
            "app.services.blockchain_service.get_blockchain_config",
            return_value=config_without_signer
        ), patch(
            "app.services.blockchain_service.get_web3_provider",
            return_value=self.web3
        ), patch(
            "app.services.blockchain_service.get_contract_instance",
            return_value=self.contract
        ), patch(
            "app.services.blockchain_service.recover_existing_anchor",
            return_value=recovered
        ) as recover:
            result = anchor_evidence(
                self.evidence_id,
                self.file_hash,
                self.ipfs_cid,
                self.custody_hash
            )

        self.assertEqual(result, recovered)
        recover.assert_called_once_with(
            evidence_id=self.evidence_id,
            file_hash=self.file_hash,
            ipfs_cid=self.ipfs_cid,
            custody_hash=self.custody_hash
        )
        self.web3.eth.get_balance.assert_not_called()
        self.web3.eth.send_raw_transaction.assert_not_called()


if __name__ == "__main__":
    unittest.main()
