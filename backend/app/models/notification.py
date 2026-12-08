from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime

from app.database import Base


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    recipient_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    title = Column(
        String,
        nullable=False
    )

    message = Column(
        String,
        nullable=False
    )

    notification_type = Column(
        String,
        default="CUSTODY_TRANSFER"
    )

    related_evidence_id = Column(
        Integer,
        ForeignKey("evidence.id"),
        nullable=True
    )

    related_custody_event_id = Column(
        Integer,
        ForeignKey("custody_events.id"),
        nullable=True
    )

    related_case_id = Column(
        Integer,
        ForeignKey("cases.id"),
        nullable=True
    )

    is_read = Column(
        Boolean,
        default=False
    )

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )

    # Relationship with User recipient
    recipient = relationship(
        "User",
        backref="notifications"
    )
