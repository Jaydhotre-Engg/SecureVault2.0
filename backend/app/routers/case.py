from datetime import datetime
from typing import List

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    status
)

from sqlalchemy.orm import Session

from app.database import get_db
from app.models.case import Case
from app.models.case_access import CaseAccess
from app.models.case_access_request import CaseAccessRequest
from app.models.evidence import Evidence
from app.models.user import User
from app.schemas.evidence import EvidenceResponse
from app.schemas.case import (
    CaseCreate,
    CaseUpdate,
    CaseResponse
)
from app.schemas.case_access_request import (
    CaseAccessDecision,
    CaseAccessRequestCreate,
    CaseAccessRequestResponse,
    CaseAccessStatusResponse,
)
from app.dependencies.auth import get_current_user, require_role
from app.services.access_service import can_access_case
from app.services.audit_service import log_audit
from app.services.custody_service import create_custody_event
from app.services.notification_service import create_notification


router = APIRouter()


def _serialize_access_request(access_request: CaseAccessRequest) -> CaseAccessRequestResponse:
    return CaseAccessRequestResponse(
        id=access_request.id,
        case_id=access_request.case_id,
        case_number=access_request.case.case_number,
        case_name=access_request.case.case_name,
        user_id=access_request.user_id,
        username=access_request.user.username,
        email=access_request.user.email,
        reason=access_request.reason,
        status=access_request.status,
        requested_at=access_request.requested_at,
        reviewed_by=access_request.reviewed_by,
        reviewer_username=access_request.reviewer.username if access_request.reviewer else None,
        admin_response=access_request.admin_response,
        responded_at=access_request.responded_at,
    )


def _get_case_or_404(db: Session, case_id: int) -> Case:
    case = db.query(Case).filter(Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return case


def _record_case_access_custody_events(
    db: Session,
    access_request: CaseAccessRequest,
    event_type: str,
    actor: User,
    admin_response: str | None = None,
) -> int | None:
    evidence_items = (
        db.query(Evidence)
        .filter(Evidence.case_id == access_request.case_id)
        .order_by(Evidence.id.asc())
        .all()
    )
    latest_event_id = None

    for evidence in evidence_items:
        action = event_type.removeprefix("CASE_ACCESS_").lower()
        description = (
            f"Case access request #{access_request.id} {action} "
            f"for investigator '{access_request.user.username}'. "
            f"Reason: {access_request.reason}"
        )
        if admin_response:
            description += f" Admin response: {admin_response}"

        event = create_custody_event(
            db=db,
            evidence_id=evidence.id,
            event_type=event_type,
            user_id=actor.id,
            description=description,
        )
        latest_event_id = event.id

    return latest_event_id


def generate_case_number(db: Session) -> str:
    """
    Generate the next human-readable case number.

    Example:
    CASE-2026-001
    CASE-2026-002
    """

    year = datetime.utcnow().year

    prefix = f"CASE-{year}-"

    last_case = (
        db.query(Case)
        .filter(Case.case_number.like(f"{prefix}%"))
        .order_by(Case.id.desc())
        .first()
    )

    if not last_case:
        sequence = 1
    else:
        try:
            sequence = int(
                last_case.case_number.split("-")[-1]
            ) + 1
        except (ValueError, IndexError):
            sequence = last_case.id + 1

    return f"{prefix}{sequence:03d}"


@router.post(
    "",
    response_model=CaseResponse,
    status_code=status.HTTP_201_CREATED
)
def create_case(
    case_data: CaseCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Create a new forensic case.

    Both ADMIN and INVESTIGATOR users can create cases.
    """

    case_number = generate_case_number(db)

    new_case = Case(
        case_number=case_number,
        case_name=case_data.case_name.strip(),
        description=case_data.description,
        status="OPEN",
        created_by=current_user.id
    )

    db.add(new_case)
    db.commit()
    db.refresh(new_case)

    client_ip = request.client.host if request.client else None

    log_audit(
        db=db,
        action="CASE_CREATED",
        user_id=current_user.id,
        username=current_user.username,
        resource_type="case",
        resource_id=new_case.id,
        detail=(
            f"Created case '{new_case.case_name}' "
            f"({new_case.case_number})"
        ),
        ip_address=client_ip
    )

    return new_case


@router.get(
    "",
    response_model=List[CaseResponse]
)
def list_cases(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    List cases.

    ADMIN:
        Can see all cases.

    INVESTIGATOR:
        Can see all cases available for collaborative forensic work.
    """

    if current_user.role in ("ADMIN", "INVESTIGATOR"):
        return (
            db.query(Case)
            .order_by(Case.id.desc())
            .all()
        )

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Insufficient permissions for this resource"
    )


@router.get(
    "/access-requests/pending",
    response_model=List[CaseAccessRequestResponse]
)
def list_pending_case_access_requests(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_role("ADMIN"))
):
    requests = (
        db.query(CaseAccessRequest)
        .filter(CaseAccessRequest.status == "PENDING")
        .order_by(CaseAccessRequest.requested_at.asc(), CaseAccessRequest.id.asc())
        .all()
    )
    return [_serialize_access_request(item) for item in requests]


@router.post(
    "/access-requests/{request_id}/decision",
    response_model=CaseAccessRequestResponse
)
def decide_case_access_request(
    request_id: int,
    decision: CaseAccessDecision,
    request: Request,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_role("ADMIN"))
):
    access_request = (
        db.query(CaseAccessRequest)
        .filter(CaseAccessRequest.id == request_id)
        .first()
    )
    if not access_request:
        raise HTTPException(status_code=404, detail="Case access request not found")
    if access_request.status != "PENDING":
        raise HTTPException(status_code=409, detail="This case access request has already been answered")

    access_request.status = decision.decision
    access_request.admin_response = decision.response
    access_request.reviewed_by = admin_user.id
    access_request.responded_at = datetime.utcnow()

    if decision.decision == "APPROVED":
        grant = (
            db.query(CaseAccess)
            .filter(
                CaseAccess.case_id == access_request.case_id,
                CaseAccess.user_id == access_request.user_id
            )
            .first()
        )
        if grant is None:
            db.add(CaseAccess(
                case_id=access_request.case_id,
                user_id=access_request.user_id,
                granted_by=admin_user.id,
                status="ACTIVE"
            ))
        else:
            grant.granted_by = admin_user.id
            grant.granted_at = datetime.utcnow()
            grant.status = "ACTIVE"

    event_type = f"CASE_ACCESS_{decision.decision}"
    latest_event_id = _record_case_access_custody_events(
        db=db,
        access_request=access_request,
        event_type=event_type,
        actor=admin_user,
        admin_response=decision.response,
    )

    case = access_request.case
    create_notification(
        db=db,
        recipient_id=access_request.user_id,
        title=f"Case access {decision.decision.lower()}",
        message=(
            f"Your request to access {case.case_number} — {case.case_name} "
            f"was {decision.decision.lower()}. Admin response: {decision.response}"
        ),
        notification_type="CASE_ACCESS_DECISION",
        related_custody_event_id=latest_event_id,
        related_case_id=case.id,
    )

    db.commit()
    db.refresh(access_request)

    client_ip = request.client.host if request.client else None
    log_audit(
        db=db,
        action=f"CASE_ACCESS_{decision.decision}",
        user_id=admin_user.id,
        username=admin_user.username,
        resource_type="case_access_request",
        resource_id=access_request.id,
        detail=(
            f"Case access request #{access_request.id} for "
            f"{case.case_number} was {decision.decision.lower()}. "
            f"Response: {decision.response}"
        ),
        ip_address=client_ip,
    )

    return _serialize_access_request(access_request)


@router.get(
    "/{case_id}",
    response_model=CaseResponse
)
def get_case(
    case_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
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

    if current_user.role not in ("ADMIN", "INVESTIGATOR"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions for this resource"
        )

    return case


@router.get(
    "/{case_id}/access-status",
    response_model=CaseAccessStatusResponse
)
def get_case_access_status(
    case_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    _get_case_or_404(db, case_id)
    latest_request = (
        db.query(CaseAccessRequest)
        .filter(
            CaseAccessRequest.case_id == case_id,
            CaseAccessRequest.user_id == current_user.id
        )
        .order_by(CaseAccessRequest.id.desc())
        .first()
    )
    return CaseAccessStatusResponse(
        has_access=can_access_case(db, current_user, case_id),
        request=_serialize_access_request(latest_request) if latest_request else None,
    )


@router.post(
    "/{case_id}/access-requests",
    response_model=CaseAccessRequestResponse,
    status_code=status.HTTP_201_CREATED
)
def request_case_access(
    case_id: int,
    request_data: CaseAccessRequestCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    case = _get_case_or_404(db, case_id)
    if current_user.role != "INVESTIGATOR":
        raise HTTPException(status_code=403, detail="Only investigators can request case access")
    if case.created_by == current_user.id:
        raise HTTPException(status_code=409, detail="You already have access to your own case")
    if can_access_case(db, current_user, case_id):
        raise HTTPException(status_code=409, detail="You already have access to this case")

    pending_request = (
        db.query(CaseAccessRequest)
        .filter(
            CaseAccessRequest.case_id == case_id,
            CaseAccessRequest.user_id == current_user.id,
            CaseAccessRequest.status == "PENDING"
        )
        .first()
    )
    if pending_request:
        raise HTTPException(status_code=409, detail="You already have a pending request for this case")

    access_request = CaseAccessRequest(
        case_id=case_id,
        user_id=current_user.id,
        reason=request_data.reason,
        status="PENDING",
    )
    db.add(access_request)
    db.flush()

    client_ip = request.client.host if request.client else None
    custody_event_id = _record_case_access_custody_events(
        db=db,
        access_request=access_request,
        event_type="CASE_ACCESS_REQUESTED",
        actor=current_user,
    )

    admins = (
        db.query(User)
        .filter(User.role == "ADMIN", User.is_active.is_(True))
        .all()
    )
    for admin in admins:
        create_notification(
            db=db,
            recipient_id=admin.id,
            title="Case access request",
            message=(
                f"{current_user.username} requested access to "
                f"{case.case_number} — {case.case_name}: {request_data.reason}"
            ),
            notification_type="CASE_ACCESS_REQUEST",
            related_custody_event_id=custody_event_id,
            related_case_id=case.id,
        )

    db.commit()
    db.refresh(access_request)
    log_audit(
        db=db,
        action="CASE_ACCESS_REQUESTED",
        user_id=current_user.id,
        username=current_user.username,
        resource_type="case_access_request",
        resource_id=access_request.id,
        detail=(
            f"Requested access to case {case.case_number} "
            f"({case.case_name}). Reason: {request_data.reason}"
        ),
        ip_address=client_ip,
    )
    return _serialize_access_request(access_request)


@router.patch(
    "/{case_id}",
    response_model=CaseResponse
)
def update_case(
    case_id: int,
    case_data: CaseUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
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

    if current_user.role != "ADMIN" and case.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    if case_data.case_name is not None:
        case.case_name = case_data.case_name.strip()

    if case_data.description is not None:
        case.description = case_data.description

    if case_data.status is not None:
        case.status = case_data.status

    db.commit()
    db.refresh(case)

    client_ip = request.client.host if request.client else None

    log_audit(
        db=db,
        action="CASE_UPDATED",
        user_id=current_user.id,
        username=current_user.username,
        resource_type="case",
        resource_id=case.id,
        detail=(
            f"Updated case '{case.case_name}' "
            f"({case.case_number})"
        ),
        ip_address=client_ip
    )

    return case
@router.get(
    "/{case_id}/evidence",
    response_model=List[EvidenceResponse]
)
def get_case_evidence(
    case_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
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

    if not can_access_case(db, current_user, case.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You need approved access to view evidence in this case"
        )

    evidence_items = (
        db.query(Evidence)
        .filter(Evidence.case_id == case_id)
        .order_by(Evidence.id.desc())
        .all()
    )

    return evidence_items
