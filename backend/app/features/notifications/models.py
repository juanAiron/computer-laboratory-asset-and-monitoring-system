from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.shared.audit import Base


class NotificationReadState(Base):
    __tablename__ = "notification_read_states"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    category: Mapped[str] = mapped_column(String(32), primary_key=True)
    last_seen_audit_id: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
