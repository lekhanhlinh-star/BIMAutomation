from datetime import datetime
from typing import Dict, List, Optional
import uuid

from pydantic import BaseModel, ConfigDict, Field


class PromotionCampaignRead(BaseModel):
    id: uuid.UUID
    name: str
    banner_text: Optional[str] = None
    is_active: bool
    starts_at: datetime
    ends_at: datetime
    discount_rates: Dict[str, int] = Field(default_factory=lambda: {"1": 0, "6": 10, "12": 20})
    created_at: datetime
    updated_at: datetime
    is_currently_active: bool = False

    model_config = ConfigDict(from_attributes=True)


class PromotionCampaignUpdate(BaseModel):
    name: Optional[str] = None
    banner_text: Optional[str] = None
    is_active: Optional[bool] = None
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    discount_rates: Optional[Dict[str, int]] = None


class PublicPromotionPlan(BaseModel):
    plan_id: uuid.UUID
    duration_months: int
    name: str
    regular_price: int
    discounted_price: int
    discount_percent: int
    saving_amount: int


class PublicPromotionResponse(BaseModel):
    campaign: Optional[PromotionCampaignRead] = None
    is_active: bool = False
    plans: List[PublicPromotionPlan] = Field(default_factory=list)
