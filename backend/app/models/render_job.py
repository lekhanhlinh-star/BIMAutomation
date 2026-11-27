from datetime import datetime, timezone
from enum import Enum
from typing import TYPE_CHECKING, Any
import uuid

from sqlalchemy import Enum as SQLEnum, ForeignKey, Integer, String, Text, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.user import User


class RenderJobStatus(str, Enum):
    QUEUED = "QUEUED"
    PREPARING = "PREPARING"
    GENERATING = "GENERATING"
    VALIDATING = "VALIDATING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    CANCEL_REQUESTED = "CANCEL_REQUESTED"
    CANCELLED = "CANCELLED"


class CreditStatus(str, Enum):
    NONE = "NONE"
    RESERVED = "RESERVED"
    SETTLED = "SETTLED"
    REFUNDED = "REFUNDED"


class RenderJob(Base):
    __tablename__ = "render_jobs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("user.id", ondelete="CASCADE"), nullable=False, index=True
    )
    client_request_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    bundle_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    schema_version: Mapped[str] = mapped_column(String(32), default="1.0.0", nullable=False)
    
    status: Mapped[RenderJobStatus] = mapped_column(
        SQLEnum(RenderJobStatus, native_enum=False),
        default=RenderJobStatus.QUEUED,
        nullable=False,
        index=True,
    )
    stage: Mapped[str] = mapped_column(String(64), default="queued", nullable=False)
    view_type: Mapped[str] = mapped_column(String(32), default="auto", nullable=False)
    quality: Mapped[str] = mapped_column(String(32), default="preview_1k", nullable=False)
    
    # Store JSON representations (excluding raw base64 data to keep DB performant)
    input_assets: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    request_bundle: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    result_data: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    
    credit_cost: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    credit_status: Mapped[CreditStatus] = mapped_column(
        SQLEnum(CreditStatus, native_enum=False),
        default=CreditStatus.NONE,
        nullable=False,
    )
    
    created_at: Mapped[datetime] = mapped_column(
        default=lambda: datetime.now(timezone.utc), nullable=False
    )
    started_at: Mapped[datetime | None] = mapped_column(nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(nullable=True)

    user: Mapped["User"] = relationship("User")
