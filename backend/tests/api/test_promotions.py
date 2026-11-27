from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
import pytest

from app.models.plan import Plan
from app.models.product import Product
from app.models.promotion_campaign import PromotionCampaign
from app.models.user import User, UserRole, UserStatus
from tests.conftest import TestSessionLocal


@pytest.mark.asyncio
async def test_promotions_full_flow(client: TestClient) -> None:
    now = datetime.now(timezone.utc)

    async with TestSessionLocal() as session:
        product = Product(name="BIMAutomation Suite", slug="bim-suite")
        session.add(product)
        await session.flush()

        plan1 = Plan(
            product_id=product.id,
            name="Gói 1 tháng",
            duration_months=1,
            price=250000,
        )
        plan6 = Plan(
            product_id=product.id,
            name="Gói 6 tháng",
            duration_months=6,
            price=1500000,
        )
        plan12 = Plan(
            product_id=product.id,
            name="Gói 1 năm",
            duration_months=12,
            price=2500000,
        )
        session.add_all([plan1, plan6, plan12])

        campaign = PromotionCampaign(
            name="Chương trình ưu đãi thử nghiệm",
            banner_text="Ưu đãi 10% gói 6 tháng, 20% gói 1 năm",
            is_active=True,
            starts_at=now - timedelta(days=1),
            ends_at=now + timedelta(days=7),
            discount_rates={"1": 0, "6": 10, "12": 20},
        )
        session.add(campaign)
        await session.commit()
        plan6_id = str(plan6.id)
        plan12_id = str(plan12.id)

    # 1. Public promotions endpoint
    res = client.get("/api/v1/promotions/current")
    assert res.status_code == 200
    data = res.json()
    assert data["is_active"] is True
    assert data["campaign"]["name"] == "Chương trình ưu đãi thử nghiệm"
    plans_by_dur = {p["duration_months"]: p for p in data["plans"]}

    # Check 1 month: 0% discount
    assert plans_by_dur[1]["discounted_price"] == 250000
    assert plans_by_dur[1]["discount_percent"] == 0

    # Check 6 months: 10% discount -> 1.350.000đ
    assert plans_by_dur[6]["discounted_price"] == 1350000
    assert plans_by_dur[6]["discount_percent"] == 10
    assert plans_by_dur[6]["saving_amount"] == 150000

    # Check 12 months: 20% discount on 3.000.000 -> 2.400.000đ
    assert plans_by_dur[12]["discounted_price"] == 2400000
    assert plans_by_dur[12]["discount_percent"] == 20
    assert plans_by_dur[12]["saving_amount"] == 600000

    # 2. Test User Order during promotion
    client.post(
        "/api/v1/auth/register",
        json={"email": "promo_buyer@example.com", "password": "password123"},
    )
    login_res = client.post(
        "/api/v1/auth/jwt/login",
        data={"username": "promo_buyer@example.com", "password": "password123"},
    )
    user_token = login_res.json()["access_token"]
    user_headers = {"Authorization": f"Bearer {user_token}"}

    # Order 6-month plan -> should be discounted to 1.350.000đ
    order_res = client.post(
        "/api/v1/orders",
        headers=user_headers,
        json={"plan_id": plan6_id},
    )
    assert order_res.status_code == 201
    order_data = order_res.json()
    assert order_data["amount"] == 1350000
    assert order_data["discount_amount"] == 150000
    assert order_data["campaign_id"] is not None

    # Check VietQR matches discounted amount
    qr_res = client.get(f"/api/v1/orders/{order_data['id']}/qr", headers=user_headers)
    assert qr_res.status_code == 200
    assert qr_res.json()["amount"] == 1350000

    # 3. Test Admin Promotion Management
    from fastapi_users.password import PasswordHelper
    helper = PasswordHelper()
    async with TestSessionLocal() as session:
        admin_user = User(
            email="admin_promo@example.com",
            hashed_password=helper.hash("adminpwd123"),
            is_active=True,
            is_superuser=True,
            is_verified=True,
            role=UserRole.ADMIN,
            status=UserStatus.ACTIVE,
        )
        session.add(admin_user)
        await session.commit()

    admin_login = client.post(
        "/api/v1/auth/jwt/login",
        data={"username": "admin_promo@example.com", "password": "adminpwd123"},
    )
    admin_token = admin_login.json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Non-admin trying to access admin endpoint -> 403
    forbidden_res = client.get("/api/v1/admin/promotions", headers=user_headers)
    assert forbidden_res.status_code == 403

    # Admin GET promotions
    admin_res = client.get("/api/v1/admin/promotions", headers=admin_headers)
    assert admin_res.status_code == 200
    assert admin_res.json()["name"] == "Chương trình ưu đãi thử nghiệm"

    # Admin PUT promotions (e.g. toggle off)
    put_res = client.put(
        "/api/v1/admin/promotions",
        headers=admin_headers,
        json={"is_active": False, "banner_text": "Tạm dừng ưu đãi"},
    )
    assert put_res.status_code == 200
    assert put_res.json()["is_active"] is False

    # Now public endpoint shows is_active = False
    public_res2 = client.get("/api/v1/promotions/current")
    assert public_res2.status_code == 200
    assert public_res2.json()["is_active"] is False
