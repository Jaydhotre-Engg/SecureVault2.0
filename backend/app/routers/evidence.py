import hashlib
import logging
import os
from typing import List
from fastapi import (
    APIRouter,
    BackgroundTasks,
    UploadFile,
    File,
    Form,
    Depends,
    HTTPException,
    Request,
    status
)
from fastapi.responses import Response
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from app.database import SessionLocal, get_db
from app.models.evidence import Evidence
from app.models.user import User
from app.models.case import Case
from app.models.case_access import CaseAccess
from app.models.custody_event import CustodyEvent
from app.schemas.evidence import (
    EvidenceResponse,
    BlockchainVerificationResponse,
    BlockchainAnchorRecoveryResponse,
    UnifiedVerificationResponse
)
# from app.services.file_service import save_encrypted_file # Deprecated in Phase 2D
from app.services.hash_service import calculate_sha256
from app.services.encryption_service import encrypt_data, decrypt_data
from app.services.ipfs_service import upload_to_pinata, download_from_ipfs
from app.services.audit_service import log_audit
from app.services.custody_service import create_custody_event
from app.services.blockchain_service import (
    anchor_evidence,
    recover_existing_anchor,
    verify_evidence_onchain
)
from app.services.unified_verification_service import perform_unified_verification
from app.services.access_service import can_access_case, can_access_evidence
from app.dependencies.auth import get_current_user

router = APIRouter()
logger = logging.getLogger("securevault.evidence")


def _require_evidence_access(db: Session, evidence: Evidence, user: User, action: str) -> None:
    if not can_access_evidence(db, user, evidence):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied: You do not have permission to {action} this evidence"
        )


def _anchor_evidence_in_background(
    evidence_id: int,
    user_id: int,
    username: str,
    ip_address: str | None,
) -> None:
    db = SessionLocal()
    try:
        evidence = db.query(Evidence).filter(Evidence.id == evidence_id).first()
        if not evidence:
            logger.error("Cannot anchor evidence #%s: record no longer exists.", evidence_id)
            return
        if evidence.blockchain_status != "PENDING":
            return

        registered_event = (
            db.query(CustodyEvent)
            .filter(
                CustodyEvent.evidence_id == evidence.id,
                CustodyEvent.event_type == "REGISTERED",
            )
            .order_by(CustodyEvent.id.asc())
            .first()
        )
        if not registered_event:
            anchor_error = "No REGISTERED custody event exists for this evidence."
        else:
            anchor_args = {
                "evidence_id": evidence.id,
                "file_hash": evidence.file_hash,
                "ipfs_cid": evidence.ipfs_cid,
                "custody_hash": registered_event.event_hash,
            }
            db.commit()
            try:
                anchor_result = anchor_evidence(**anchor_args)
            except Exception as err:
                anchor_error = str(err)
            else:
                evidence = db.query(Evidence).filter(Evidence.id == evidence_id).first()
                if not evidence:
                    logger.error(
                        "Evidence #%s was removed after its blockchain proof was anchored.",
                        evidence_id,
                    )
                    return
                evidence.blockchain_tx = anchor_result["tx_hash"]
                evidence.blockchain_status = "ANCHORED"
                evidence.blockchain_error = None
                db.commit()
                log_audit(
                    db=db,
                    action="BLOCKCHAIN_ANCHORED",
                    user_id=user_id,
                    username=username,
                    resource_type="evidence",
                    resource_id=evidence.id,
                    detail=(
                        f"Evidence #{evidence.id} anchored to Ethereum Sepolia: "
                        f"Tx {anchor_result['tx_hash']} in block {anchor_result['block_number']}"
                    ),
                    ip_address=ip_address,
                )
                return

        evidence.blockchain_status = "FAILED"
        evidence.blockchain_error = anchor_error
        db.commit()
        log_audit(
            db=db,
            action="BLOCKCHAIN_ANCHOR_FAILED",
            user_id=user_id,
            username=username,
            resource_type="evidence",
            resource_id=evidence.id,
            detail=f"Blockchain anchor failed for evidence #{evidence.id}: {anchor_error}",
            ip_address=ip_address,
        )
        logger.error("Blockchain anchor failed for evidence #%s: %s", evidence.id, anchor_error)
    except Exception:
        db.rollback()
        logger.exception("Background anchoring failed while updating evidence #%s.", evidence_id)
        raise
    finally:
        db.close()


@router.post("/upload")
async def upload_evidence(
    background_tasks: BackgroundTasks,
    request: Request,
    case_id: int = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    
    
    """
    Upload and encrypt evidence.

    Security Rules:
    - Requires authenticated user.
    - Automatically links uploaded_by to current_user.id.
    - Encrypts file data using existing Fernet layer.
    - Calculates original SHA-256 hash before encryption.
    - Logs EVIDENCE_UPLOADED audit event.
    """
    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="File name is required"
        )
        # Verify that the selected case exists
    case = (
        db.query(Case)
        .filter(Case.id == case_id)
        .first()
    )

    if not case:
        raise HTTPException(
            status_code=404,
            detail="Case not found"
        )

    # Verify authorized access to the case
    if not can_access_case(db, current_user, case.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You need approved access to add evidence to this case"
        )

    # Do not allow evidence upload into closed/archived cases
    if case.status != "OPEN":
        raise HTTPException(
            status_code=400,
            detail=f"Case is {case.status}. Evidence can only be added to OPEN cases."
        )
    # Read original evidence
    original_data = await file.read()

    if not original_data:
        raise HTTPException(
            status_code=400,
            detail="File is empty"
        )

    # Calculate SHA-256 of ORIGINAL evidence
    sha256 = hashlib.sha256(original_data).hexdigest()

    # Encrypt original evidence using existing Fernet service
    encrypted_data = encrypt_data(original_data)

    # Phase 2D: Local storage is deprecated.
    # We no longer save the encrypted file locally.
    file_path = "DEPRECATED_LOCAL_STORAGE"

    # Upload the ENCRYPTED artifact to IPFS via Pinata
    try:
        # We upload the ciphertext, appending .enc so Pinata sees it as encrypted
        ipfs_cid = upload_to_pinata(encrypted_data, f"{file.filename}.enc")
    except ValueError as val_err:
        raise HTTPException(
            status_code=500,
            detail=f"IPFS Configuration Error: {str(val_err)}"
        )
    except RuntimeError as run_err:
        raise HTTPException(
            status_code=502,
            detail=f"IPFS Upload Failed: {str(run_err)}"
        )

    # Save metadata with ownership (now including ipfs_cid)
    evidence = Evidence(
        case_id=case.id,
        filename=file.filename,
        file_hash=sha256,
        file_size=len(original_data),
        storage_path=file_path,
        ipfs_cid=ipfs_cid,
        verification_status="PENDING",
        uploaded_by=current_user.id,
        blockchain_status="PENDING",
    )

    db.add(evidence)
    db.commit()
    db.refresh(evidence)

    # Trigger Chain of Custody Event
    custody_event = create_custody_event(
        db,
        evidence_id=evidence.id,
        event_type="REGISTERED",
        user_id=current_user.id,
        description="Evidence uploaded and registered."
    )
    db.commit()

    # Log audit event for evidence upload
    client_ip = request.client.host if request.client else None
    log_audit(
        db=db,
        action="EVIDENCE_UPLOADED",
        user_id=current_user.id,
        username=current_user.username,
        resource_type="evidence",
        resource_id=evidence.id,
        detail=f"Uploaded evidence '{evidence.filename}' (size: {evidence.file_size} bytes, sha256: {evidence.file_hash[:16]}...)",
        ip_address=client_ip
    )

    background_tasks.add_task(
        _anchor_evidence_in_background,
        evidence.id,
        current_user.id,
        current_user.username,
        client_ip,
    )

    return {
        "message": "Evidence uploaded and encrypted successfully",
        "case": {
            "id": case.id,
            "case_number": case.case_number,
            "case_name": case.case_name
        },
        "evidence": {
            "id": evidence.id,
            "case_id": evidence.case_id,
            "filename": evidence.filename,
            "size": evidence.file_size,
            "sha256": evidence.file_hash,
            "status": evidence.verification_status,
            "uploaded_by": evidence.uploaded_by,
            "ipfs_cid": evidence.ipfs_cid,
            "blockchain_tx": evidence.blockchain_tx,
            "blockchain_status": evidence.blockchain_status,
            "blockchain_error": evidence.blockchain_error,
            "encrypted": True
        }
    }


@router.get("", response_model=List[EvidenceResponse])
def list_evidence(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    List evidence records.

    Access Rules:
    - ADMIN: Can view all evidence records.
    - INVESTIGATOR: Can view own evidence records (plus legacy unassigned records).
    """
    if current_user.role == "ADMIN":
        return db.query(Evidence).order_by(Evidence.id).all()

    accessible_case_ids = (
        db.query(Case.id)
        .outerjoin(
            CaseAccess,
            and_(
                CaseAccess.case_id == Case.id,
                CaseAccess.user_id == current_user.id,
                CaseAccess.status == "ACTIVE"
            )
        )
        .filter(
            or_(
                Case.created_by == current_user.id,
                CaseAccess.id.isnot(None)
            )
        )
    )

    return db.query(Evidence).filter(
        or_(
            Evidence.uploaded_by == current_user.id,
            Evidence.uploaded_by.is_(None),
            Evidence.case_id.in_(accessible_case_ids)
        )
    ).order_by(Evidence.id).all()


@router.get("/{evidence_id}", response_model=EvidenceResponse)
def get_evidence(
    evidence_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Retrieve single evidence record.

    Access Rules:
    - ADMIN: Can view any evidence record.
    - INVESTIGATOR: Can only view own or unassigned legacy evidence.
    """
    evidence = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not evidence:
        raise HTTPException(
            status_code=404,
            detail="Evidence not found"
        )

    _require_evidence_access(db, evidence, current_user, "view")

    return evidence


@router.post(
    "/{evidence_id}/blockchain/recover",
    response_model=BlockchainAnchorRecoveryResponse
)
def recover_evidence_blockchain_transaction(
    evidence_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    evidence = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")

    _require_evidence_access(db, evidence, current_user, "recover")

    if evidence.blockchain_tx:
        return {
            "evidence_id": evidence.id,
            "transaction_hash": evidence.blockchain_tx,
            "block_number": None,
            "recovered": False
        }

    registered_events = (
        db.query(CustodyEvent)
        .filter(CustodyEvent.evidence_id == evidence.id, CustodyEvent.event_type == "REGISTERED")
        .order_by(CustodyEvent.id.asc())
        .all()
    )
    if len(registered_events) != 1:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A unique REGISTERED custody event is required to match the on-chain proof."
        )
    if not evidence.ipfs_cid:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This evidence record has no IPFS content ID to match against the on-chain proof."
        )

    try:
        anchor = recover_existing_anchor(
            evidence_id=evidence.id,
            file_hash=evidence.file_hash,
            ipfs_cid=evidence.ipfs_cid,
            custody_hash=registered_events[0].event_hash
        )
    except (LookupError, ValueError) as err:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(err)) from err
    except ConnectionError as err:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to connect to Ethereum Sepolia to recover the existing proof."
        ) from err
    except Exception as err:
        logger.error(
            "Blockchain proof recovery failed for evidence #%s (%s)",
            evidence.id,
            type(err).__name__
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to recover the existing blockchain transaction reference."
        ) from err

    evidence.blockchain_tx = anchor["tx_hash"]
    db.commit()
    db.refresh(evidence)

    client_ip = request.client.host if request.client else None
    log_audit(
        db=db,
        action="BLOCKCHAIN_ANCHOR_RECOVERED",
        user_id=current_user.id,
        username=current_user.username,
        resource_type="evidence",
        resource_id=evidence.id,
        detail=f"Recovered the existing Sepolia transaction reference for evidence #{evidence.id}.",
        ip_address=client_ip
    )

    return {
        "evidence_id": evidence.id,
        "transaction_hash": anchor["tx_hash"],
        "block_number": anchor["block_number"],
        "recovered": True
    }


@router.post("/{evidence_id}/verify")
def verify_evidence(
    evidence_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Verify evidence integrity by decrypting in memory and recalculating SHA-256 hash.

    Access Rules:
    - ADMIN: Can verify any evidence record.
    - INVESTIGATOR: Can only verify own or unassigned legacy evidence.
    """
    evidence = db.query(Evidence).filter(
        Evidence.id == evidence_id
    ).first()

    if not evidence:
        raise HTTPException(
            status_code=404,
            detail="Evidence not found"
        )

    # Check access permission
    _require_evidence_access(db, evidence, current_user, "verify")

    try:
        if evidence.ipfs_cid:
            try:
                # Phase 2B/2C: Retrieve encrypted artifact from IPFS
                encrypted_data = download_from_ipfs(evidence.ipfs_cid)
            except Exception as e:
                # Do not silently fall back. If IPFS fails, fail the request.
                raise HTTPException(
                    status_code=502,
                    detail=f"IPFS Retrieval Failed: {str(e)}"
                )
        else:
            # Phase 2D: Fallback for old legacy records that don't have IPFS CID
            if not evidence.storage_path or evidence.storage_path == "DEPRECATED_LOCAL_STORAGE":
                raise HTTPException(
                    status_code=404,
                    detail="Evidence not available on IPFS and local storage represents a deprecated artifact"
                )
            absolute_path = os.path.abspath(evidence.storage_path)
            with open(absolute_path, "rb") as file:
                encrypted_data = file.read()

        # Decrypt in memory using existing Fernet layer
        original_data = decrypt_data(encrypted_data)

        # Calculate hash of decrypted original evidence
        current_hash = hashlib.sha256(original_data).hexdigest()

    except HTTPException:
        raise
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Stored evidence file not found"
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to decrypt evidence"
        )

    if current_hash == evidence.file_hash:
        evidence.verification_status = "VALID"
        status_result = "VALID"
        event_type = "VERIFIED"
    else:
        evidence.verification_status = "TAMPERED"
        status_result = "TAMPERED"
        event_type = "INTEGRITY_FAILED"

    # Trigger Chain of Custody Event
    create_custody_event(
        db,
        evidence_id=evidence.id,
        event_type=event_type,
        user_id=current_user.id,
        description=f"Evidence verification resulted in {status_result}."
    )

    db.commit()

    # Record audit log
    client_ip = request.client.host if request.client else None
    log_audit(
        db=db,
        action="EVIDENCE_VERIFIED",
        user_id=current_user.id,
        username=current_user.username,
        resource_type="evidence",
        resource_id=evidence.id,
        detail=f"Verification status: {status_result} (stored hash: {evidence.file_hash[:16]}..., current: {current_hash[:16]}...)",
        ip_address=client_ip
    )

    return {
        "evidence_id": evidence.id,
        "filename": evidence.filename,
        "stored_hash": evidence.file_hash,
        "current_hash": current_hash,
        "status": status_result
    }

@router.get("/{evidence_id}/download")
def download_evidence(
    evidence_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Download decrypted evidence file.
    Must retrieve from IPFS if ipfs_cid is present, without silent fallback to local storage.
    """
    evidence = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not evidence:
        raise HTTPException(
            status_code=404,
            detail="Evidence not found"
        )
        
    # Check access permission
    _require_evidence_access(db, evidence, current_user, "download")
        
    try:
        if evidence.ipfs_cid:
            try:
                encrypted_data = download_from_ipfs(evidence.ipfs_cid)
            except Exception as e:
                # 9. Do NOT silently switch back to local storage if IPFS fails.
                # 10. If IPFS retrieval fails, return a clear error.
                raise HTTPException(
                    status_code=502,
                    detail=f"IPFS Retrieval Failed: {str(e)}"
                )
        else:
            # Phase 2D: Fallback for old legacy records that don't have IPFS CID
            if not evidence.storage_path or evidence.storage_path == "DEPRECATED_LOCAL_STORAGE":
                raise HTTPException(
                    status_code=404,
                    detail="Evidence not available on IPFS and local storage represents a deprecated artifact"
                )
            absolute_path = os.path.abspath(evidence.storage_path)
            with open(absolute_path, "rb") as file:
                encrypted_data = file.read()
                
        original_data = decrypt_data(encrypted_data)
        
        # Verify hash before returning (optional but good practice to ensure integrity upon download)
        current_hash = hashlib.sha256(original_data).hexdigest()
        if current_hash != evidence.file_hash:
            raise HTTPException(
                status_code=409,
                detail="Integrity check failed. Recorded hash does not match stored content."
            )
            
    except HTTPException:
        raise
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Stored evidence file not found locally"
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to decrypt evidence: {str(e)}"
        )

    # Trigger Chain of Custody Event
    create_custody_event(
        db,
        evidence_id=evidence.id,
        event_type="ACCESSED",
        user_id=current_user.id,
        description="Evidence successfully downloaded."
    )
    db.commit()

    # Log audit event
    client_ip = request.client.host if request.client else None
    log_audit(
        db=db,
        action="EVIDENCE_DOWNLOADED",
        user_id=current_user.id,
        username=current_user.username,
        resource_type="evidence",
        resource_id=evidence.id,
        detail=f"Downloaded evidence '{evidence.filename}'",
        ip_address=client_ip
    )
    
    return Response(
        content=original_data,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{evidence.filename}"'}
    )


@router.post("/{evidence_id}/blockchain/verify", response_model=BlockchainVerificationResponse)
@router.get("/{evidence_id}/blockchain/verify", response_model=BlockchainVerificationResponse)
def verify_evidence_blockchain(
    evidence_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Cryptographically verify evidence proof against the Ethereum Sepolia smart contract.

    Compares:
      - Database Evidence ID vs On-Chain Evidence ID
      - Database Original File SHA-256 vs On-Chain Evidence Hash
      - Database IPFS CID vs On-Chain IPFS CID
      - Latest Chain of Custody Event Hash vs On-Chain Anchored Custody Hash

    Access Rules:
      - ADMIN: Can verify any evidence record.
      - INVESTIGATOR: Can only verify own or unassigned legacy evidence.
    """
    evidence = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not evidence:
        raise HTTPException(
            status_code=404,
            detail="Evidence not found"
        )

    # Check access permission
    _require_evidence_access(db, evidence, current_user, "verify")

    # Fetch genesis REGISTERED custody event for on-chain anchoring verification
    registered_events = (
        db.query(CustodyEvent)
        .filter(CustodyEvent.evidence_id == evidence.id, CustodyEvent.event_type == "REGISTERED")
        .order_by(CustodyEvent.id.asc())
        .all()
    )
    if len(registered_events) == 0:
        raise HTTPException(
            status_code=400,
            detail="GENESIS_CUSTODY_MISSING: No REGISTERED custody event found for this evidence."
        )
    elif len(registered_events) > 1:
        raise HTTPException(
            status_code=400,
            detail="GENESIS_CUSTODY_AMBIGUOUS: Multiple REGISTERED custody events found."
        )
    current_custody_hash = registered_events[0].event_hash

    # Perform on-chain verification
    try:
        verification_result = verify_evidence_onchain(
            evidence_id=evidence.id,
            file_hash=evidence.file_hash,
            ipfs_cid=evidence.ipfs_cid,
            current_custody_hash=current_custody_hash,
            blockchain_tx=evidence.blockchain_tx
        )
    except ConnectionError as conn_err:
        raise HTTPException(
            status_code=502,
            detail=f"Blockchain connection error: {str(conn_err)}"
        )
    except ValueError as val_err:
        raise HTTPException(
            status_code=400,
            detail=str(val_err)
        )
    except Exception as err:
        raise HTTPException(
            status_code=500,
            detail=f"Blockchain verification failed: {str(err)}"
        )

    # Record security audit log
    client_ip = request.client.host if request.client else None
    is_verified = verification_result.get("blockchain_verified", False)
    audit_action = "BLOCKCHAIN_VERIFIED" if is_verified else "BLOCKCHAIN_VERIFICATION_FAILED"

    log_audit(
        db=db,
        action=audit_action,
        user_id=current_user.id,
        username=current_user.username,
        resource_type="evidence",
        resource_id=evidence.id,
        detail=(
            f"Blockchain verification {'PASSED' if is_verified else 'FAILED'} for evidence #{evidence.id}. "
            f"Matches: SHA={verification_result.get('evidence_hash_match')}, "
            f"IPFS={verification_result.get('ipfs_cid_match')}, "
            f"Custody={verification_result.get('custody_hash_match')}. "
            f"Mismatches: {verification_result.get('mismatches')}"
        ),
        ip_address=client_ip
    )

    return verification_result


@router.post("/{evidence_id}/unified-verify", response_model=UnifiedVerificationResponse)
@router.get("/{evidence_id}/unified-verify", response_model=UnifiedVerificationResponse)
def unified_verify_evidence(
    evidence_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Unified Evidence Verification Workflow (Phase 5).
    Combines:
      1. File Integrity Verification (Decrypted buffer vs stored SHA-256)
      2. IPFS Storage Verification (Decentralized storage retrieval & hash match)
      3. Chain of Custody Verification (Cryptographic event chain continuity)
      4. Blockchain Verification (Ethereum Sepolia smart contract proof query)

    Access Rules:
      - ADMIN: Can verify any evidence record.
      - INVESTIGATOR: Can only verify own or unassigned legacy evidence.
    """
    evidence = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not evidence:
        raise HTTPException(
            status_code=404,
            detail="Evidence not found"
        )

    # Check authorization
    _require_evidence_access(db, evidence, current_user, "verify")

    # Run orchestration service
    result = perform_unified_verification(db, evidence)

    # Update database verification status based on file integrity / tamper result
    if result["file_integrity"]["status"] == "VALID":
        evidence.verification_status = "VALID"
    elif result["file_integrity"]["status"] == "TAMPERED":
        evidence.verification_status = "TAMPERED"

    db.commit()

    # Determine audit action
    overall = result.get("overall_status", "PARTIALLY_VERIFIED")
    if overall == "FULLY_VERIFIED":
        audit_action = "EVIDENCE_VERIFICATION_COMPLETED"
    elif overall == "VERIFICATION_FAILED":
        audit_action = "EVIDENCE_VERIFICATION_FAILED"
    elif overall == "VERIFICATION_UNAVAILABLE":
        audit_action = "EVIDENCE_VERIFICATION_UNAVAILABLE"
    else:
        audit_action = "EVIDENCE_PARTIALLY_VERIFIED"

    client_ip = request.client.host if request.client else None
    log_audit(
        db=db,
        action=audit_action,
        user_id=current_user.id,
        username=current_user.username,
        resource_type="evidence",
        resource_id=evidence.id,
        detail=(
            f"Unified verification: status={overall}, "
            f"File={result['file_integrity']['status']}, "
            f"IPFS={result['ipfs']['status']}, "
            f"Custody={result['custody']['status']}, "
            f"Blockchain={result['blockchain']['status']}"
        ),
        ip_address=client_ip
    )

    return result


