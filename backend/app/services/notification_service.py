from sqlalchemy.orm import Session
from typing import Optional, List

from app.models.notification import Notification


def create_notification(
    db: Session,
    recipient_id: int,
    title: str,
    message: str,
    notification_type: str = "CUSTODY_TRANSFER",
    related_evidence_id: Optional[int] = None,
    related_custody_event_id: Optional[int] = None,
    related_case_id: Optional[int] = None
) -> Notification:
    """
    Create and persist a notification for a recipient user.
    """
    notification = Notification(
        recipient_id=recipient_id,
        title=title,
        message=message,
        notification_type=notification_type,
        related_evidence_id=related_evidence_id,
        related_custody_event_id=related_custody_event_id,
        related_case_id=related_case_id,
        is_read=False
    )
    db.add(notification)
    db.flush()
    return notification


def get_user_notifications(
    db: Session,
    recipient_id: int,
    skip: int = 0,
    limit: int = 50
) -> List[Notification]:
    """
    Retrieve notifications for a user, ordered by newest first.
    """
    return (
        db.query(Notification)
        .filter(Notification.recipient_id == recipient_id)
        .order_by(Notification.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def get_unread_count(db: Session, recipient_id: int) -> int:
    """
    Count unread notifications for a user.
    """
    return (
        db.query(Notification)
        .filter(Notification.recipient_id == recipient_id, Notification.is_read == False)
        .count()
    )


def mark_as_read(
    db: Session,
    notification_id: int,
    recipient_id: int
) -> Optional[Notification]:
    """
    Mark a specific notification as read, ensuring recipient ownership.
    """
    notification = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.recipient_id == recipient_id)
        .first()
    )
    if not notification:
        return None

    notification.is_read = True
    db.commit()
    db.refresh(notification)
    return notification


def mark_all_as_read(db: Session, recipient_id: int) -> int:
    """
    Mark all unread notifications for a user as read. Returns count updated.
    """
    query = (
        db.query(Notification)
        .filter(Notification.recipient_id == recipient_id, Notification.is_read == False)
    )
    count = query.count()
    if count > 0:
        query.update({Notification.is_read: True}, synchronize_session=False)
        db.commit()
    return count
