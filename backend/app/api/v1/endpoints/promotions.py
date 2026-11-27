from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import CurrentAdminUserDep
from app.db.session import get_async_session
from app.schemas.promotion import (
    PromotionCampaignRead,
    PromotionCampaignUpdate,
    PublicPromotionResponse,
)
from app.services import promotion_service

router = APIRouter()


@router.get(
    "/promotions/current",
    response_model=PublicPromotionResponse,
    tags=["promotions"],
)
async def get_current_promotion(
    db: Annotated[AsyncSession, Depends(get_async_session)],
) -> PublicPromotionResponse:
    """Public endpoint to get currently active promotion campaign and discounted plan prices."""
    return await promotion_service.get_public_promotion_response(db)


@router.get(
    "/admin/promotions",
    response_model=PromotionCampaignRead,
    tags=["admin"],
)
async def get_admin_promotion_settings(
    admin: CurrentAdminUserDep,
    db: Annotated[AsyncSession, Depends(get_async_session)],
) -> PromotionCampaignRead:
    """Admin endpoint to get promotion campaign configuration."""
    campaign = await promotion_service.get_latest_campaign(db)
    if not campaign:
        # Create default initial campaign if none exists
        from datetime import datetime, timedelta, timezone
        now = datetime.now(timezone.utc)
        campaign = await promotion_service.update_promotion_campaign(
            db,
            PromotionCampaignUpdate(
                name="Chương trình ưu đãi ra mắt BIMAutomation",
                banner_text="🔥 Ưu đãi đặc biệt: Giảm 10% gói 6 tháng & 20% gói 1 năm!",
                is_active=True,
                starts_at=now - timedelta(days=1),
                ends_at=now + timedelta(days=30),
                discount_rates={"1": 0, "6": 10, "12": 20},
            ),
        )
    read_obj = PromotionCampaignRead.model_validate(campaign)
    read_obj.is_currently_active = promotion_service.is_campaign_active_now(campaign)
    return read_obj


@router.put(
    "/admin/promotions",
    response_model=PromotionCampaignRead,
    tags=["admin"],
)
async def update_admin_promotion_settings(
    admin: CurrentAdminUserDep,
    payload: PromotionCampaignUpdate,
    db: Annotated[AsyncSession, Depends(get_async_session)],
) -> PromotionCampaignRead:
    """Admin endpoint to update promotion campaign configuration."""
    updated = await promotion_service.update_promotion_campaign(db, payload)
    read_obj = PromotionCampaignRead.model_validate(updated)
    read_obj.is_currently_active = promotion_service.is_campaign_active_now(updated)
    return read_obj
