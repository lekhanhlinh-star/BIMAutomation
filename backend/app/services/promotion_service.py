from datetime import datetime, timezone
from typing import Optional, Tuple
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.plan import Plan
from app.models.promotion_campaign import PromotionCampaign
from app.schemas.promotion import (
    PromotionCampaignRead,
    PromotionCampaignUpdate,
    PublicPromotionPlan,
    PublicPromotionResponse,
)

BASE_MONTHLY_RATE = 250000


def is_campaign_active_now(campaign: PromotionCampaign) -> bool:
    if not campaign.is_active:
        return False
    now = datetime.now(timezone.utc)
    # Support timezone-aware comparisons
    starts_at = (
        campaign.starts_at
        if campaign.starts_at.tzinfo
        else campaign.starts_at.replace(tzinfo=timezone.utc)
    )
    ends_at = (
        campaign.ends_at
        if campaign.ends_at.tzinfo
        else campaign.ends_at.replace(tzinfo=timezone.utc)
    )
    return starts_at <= now <= ends_at


async def get_latest_campaign(session: AsyncSession) -> Optional[PromotionCampaign]:
    result = await session.execute(
        select(PromotionCampaign).order_by(PromotionCampaign.created_at.desc())
    )
    return result.scalars().first()


async def get_active_campaign(session: AsyncSession) -> Optional[PromotionCampaign]:
    result = await session.execute(
        select(PromotionCampaign)
        .where(PromotionCampaign.is_active == True)
        .order_by(PromotionCampaign.created_at.desc())
    )
    campaigns = result.scalars().all()
    for camp in campaigns:
        if is_campaign_active_now(camp):
            return camp
    return None


def calculate_plan_pricing(
    plan: Plan, campaign: Optional[PromotionCampaign]
) -> Tuple[int, int, int, int]:
    """
    Returns (final_price, regular_price, discount_percent, saving_amount)
    - 1 month: 250.000đ (0% off) -> 250.000đ / month
    - 6 months: 1.500.000đ (10% off) -> 1.350.000đ (225.000đ / month)
    - 12 months: 3.000.000đ (20% off) -> 2.400.000đ (200.000đ / month)
    """
    duration = plan.duration_months
    # Benchmark full price by monthly rate
    full_price = (duration * BASE_MONTHLY_RATE) if duration > 0 else 0
    regular_price = plan.price

    if not campaign or not is_campaign_active_now(campaign):
        # Outside promo: standard plan price
        saving = max(0, full_price - regular_price)
        return regular_price, regular_price, 0, saving

    rates = campaign.discount_rates or {}
    pct = rates.get(str(duration), rates.get(duration, 0))

    if pct and pct > 0:
        discounted = int(full_price * (100 - pct) / 100)
        saving = full_price - discounted
        return discounted, full_price, pct, saving

    saving = max(0, full_price - regular_price)
    return regular_price, regular_price, 0, saving


async def get_public_promotion_response(
    session: AsyncSession,
) -> PublicPromotionResponse:
    campaign = await get_active_campaign(session)
    plans_res = await session.execute(
        select(Plan).where(Plan.is_active == True).order_by(Plan.duration_months.asc())
    )
    plans = plans_res.scalars().all()

    promo_plans: list[PublicPromotionPlan] = []
    for plan in plans:
        if plan.duration_months == 0:
            continue
        final_price, regular_price, pct, saving = calculate_plan_pricing(plan, campaign)
        promo_plans.append(
            PublicPromotionPlan(
                plan_id=plan.id,
                duration_months=plan.duration_months,
                name=plan.name,
                regular_price=regular_price,
                discounted_price=final_price,
                discount_percent=pct,
                saving_amount=saving,
            )
        )

    camp_read = None
    if campaign:
        camp_read = PromotionCampaignRead.model_validate(campaign)
        camp_read.is_currently_active = is_campaign_active_now(campaign)

    return PublicPromotionResponse(
        campaign=camp_read,
        is_active=campaign is not None and is_campaign_active_now(campaign),
        plans=promo_plans,
    )


async def update_promotion_campaign(
    session: AsyncSession, update_data: PromotionCampaignUpdate
) -> PromotionCampaign:
    campaign = await get_latest_campaign(session)
    now = datetime.now(timezone.utc)

    if not campaign:
        campaign = PromotionCampaign(
            name=update_data.name or "Chương trình ưu đãi BIMAutomation",
            banner_text=update_data.banner_text
            or "🔥 Ưu đãi đặc biệt: Giảm 10% gói 6 tháng & 20% gói 1 năm!",
            is_active=update_data.is_active if update_data.is_active is not None else True,
            starts_at=update_data.starts_at or now,
            ends_at=update_data.ends_at or now,
            discount_rates=update_data.discount_rates or {"1": 0, "6": 10, "12": 20},
        )
        session.add(campaign)
    else:
        if update_data.name is not None:
            campaign.name = update_data.name
        if update_data.banner_text is not None:
            campaign.banner_text = update_data.banner_text
        if update_data.is_active is not None:
            campaign.is_active = update_data.is_active
        if update_data.starts_at is not None:
            campaign.starts_at = update_data.starts_at
        if update_data.ends_at is not None:
            campaign.ends_at = update_data.ends_at
        if update_data.discount_rates is not None:
            campaign.discount_rates = update_data.discount_rates
        campaign.updated_at = now

    await session.commit()
    await session.refresh(campaign)
    return campaign
