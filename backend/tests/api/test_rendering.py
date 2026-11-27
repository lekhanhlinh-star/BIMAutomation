import pytest
from unittest.mock import patch, MagicMock, AsyncMock
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.schemas.rendering import (
    PresetsCatalogResponse,
    RenderResponse,
    RenderMetadata,
    RenderTaskStatus
)

@pytest.mark.asyncio
async def test_rendering_presets_endpoint():
    mock_catalog = PresetsCatalogResponse(
        archetypes=[],
        view_types=[],
        interior_styles=[],
        exterior_styles=[],
        lighting_presets=[],
        material_presets=[],
        context_presets=[],
        camera_perspectives=[],
        geometry_modes=[],
        preservation_elements=[],
        quick_tags=[]
    )

    with patch("app.services.rendering_client.rendering_client.get_presets", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_catalog

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            resp = await ac.get("/api/v1/rendering/presets")

        assert resp.status_code == 200
        data = resp.json()
        assert "preservation_elements" in data
        assert "geometry_modes" in data

@pytest.mark.asyncio
async def test_rendering_render_async_enqueue():
    mock_task = MagicMock()
    mock_task.id = "mock-task-uuid-12345"

    with patch("app.tasks.rendering_tasks.render_architecture_task.delay", return_value=mock_task):
        payload = {
            "image_base64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
            "view_type": "exterior",
            "style": "vietnam_modern_luxury_villa",
            "lighting": "vietnam_midday_tropical",
            "material_mood": "vietnam_lava_stone_teak",
            "geometry_mode": "strict",
            "preservation_elements": ["lock_roof", "lock_fenestration"]
        }

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            resp = await ac.post("/api/v1/rendering/render", json=payload)

        assert resp.status_code == 200
        data = resp.json()
        assert data["task_id"] == "mock-task-uuid-12345"
        assert data["status"] == "PENDING"
        assert data["progress"] == 0

@pytest.mark.asyncio
async def test_rendering_task_status_polling():
    mock_async_result = MagicMock()
    mock_async_result.state = "PROCESSING"
    mock_async_result.info = {"progress": 45, "message": "Rendering in progress..."}

    with patch("app.api.v1.endpoints.rendering.AsyncResult", return_value=mock_async_result):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            resp = await ac.get("/api/v1/rendering/tasks/test-task-123")

        assert resp.status_code == 200
        data = resp.json()
        assert data["task_id"] == "test-task-123"
        assert data["status"] == "PROCESSING"
        assert data["progress"] == 45
        assert "Rendering in progress" in data["message"]

@pytest.mark.asyncio
async def test_rendering_health_endpoint():
    with patch("app.services.rendering_client.rendering_client.get_health", new_callable=AsyncMock) as mock_health:
        mock_health.return_value = {"status": "healthy", "service": "ai_rendering"}
        with patch("redis.from_url") as mock_redis:
            mock_redis.return_value.ping.return_value = True

            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
                resp = await ac.get("/api/v1/rendering/health")

            assert resp.status_code == 200
            data = resp.json()
            assert data["subsystem"] == "ai_architecture_rendering"
            assert data["ai_microservice"] == "healthy"


# ==============================================================================
# One-Click Scene Bundle & Durable RenderJob Tests
# ==============================================================================

def _get_auth_headers(client, email: str, password: str = "Password123!") -> dict:
    client.post("/api/v1/auth/register", json={"email": email, "password": password})
    login_res = client.post("/api/v1/auth/jwt/login", data={"username": email, "password": password})
    token = login_res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _make_sample_bundle(client_request_id: str = "req_revit_001", view_type: str = "auto") -> dict:
    return {
        "identification": {
            "schema_version": "1.0.0",
            "bundle_id": f"bnd_{client_request_id}",
            "client_request_id": client_request_id,
            "revit_version": "2024.2",
            "addin_version": "1.0.0",
            "view_name": "{3D - Living Room}",
        },
        "camera": {
            "projection_type": "perspective",
            "width_px": 1280,
            "height_px": 720,
        },
        "images": [
            {
                "role": "primary_rgb",
                "mime_type": "image/png",
                "width_px": 1280,
                "height_px": 720,
                "data_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
            }
        ],
        "bim_context": {
            "materials": [
                {
                    "material_id": "mat-001",
                    "name": "Oak Wood Flooring",
                    "color_rgb": [200, 160, 120],
                    "confidence": "high"
                }
            ]
        },
        "options": {
            "view_type": view_type,
            "geometry_mode": "strict",
            "quality": "preview_1k",
        }
    }


def test_submit_scene_bundle_and_idempotency(client):
    headers = _get_auth_headers(client, "user_render_1@example.com")
    mock_task = MagicMock()
    mock_task.id = "mock-task-id-999"

    with patch("app.tasks.rendering_tasks.render_architecture_task.delay", return_value=mock_task):
        bundle = _make_sample_bundle(client_request_id="req_idem_001", view_type="auto")

        # 1. Initial submission -> 201 CREATED
        res1 = client.post("/api/v1/rendering/bundles/submit", json=bundle, headers=headers)
        assert res1.status_code == 201
        data1 = res1.json()
        assert data1["client_request_id"] == "req_idem_001"
        assert data1["status"] == "QUEUED"
        assert data1["credit_status"] == "RESERVED"
        assert data1["progress"] == 5
        job_id = data1["job_id"]

        # 2. Identical submission -> 200 OK (Idempotent hit)
        res2 = client.post("/api/v1/rendering/bundles/submit", json=bundle, headers=headers)
        assert res2.status_code == 200
        data2 = res2.json()
        assert data2["job_id"] == job_id
        assert data2["client_request_id"] == "req_idem_001"

        # 3. Same client_request_id with different payload -> 409 CONFLICT
        conflicting_bundle = _make_sample_bundle(client_request_id="req_idem_001", view_type="interior")
        res3 = client.post("/api/v1/rendering/bundles/submit", json=conflicting_bundle, headers=headers)
        assert res3.status_code == 409
        assert "different parameters" in res3.json()["detail"]


def test_get_render_job_and_ownership_isolation(client):
    headers_owner = _get_auth_headers(client, "owner@example.com")
    headers_intruder = _get_auth_headers(client, "intruder@example.com")
    mock_task = MagicMock()

    with patch("app.tasks.rendering_tasks.render_architecture_task.delay", return_value=mock_task):
        bundle = _make_sample_bundle(client_request_id="req_owner_001")
        create_res = client.post("/api/v1/rendering/bundles/submit", json=bundle, headers=headers_owner)
        assert create_res.status_code == 201
        job_id = create_res.json()["job_id"]

        # 1. Owner can inspect job
        res_owner = client.get(f"/api/v1/rendering/jobs/{job_id}", headers=headers_owner)
        assert res_owner.status_code == 200
        assert res_owner.json()["job_id"] == job_id
        assert res_owner.json()["status"] == "QUEUED"

        # 2. Intruder receives 403 Forbidden
        res_intruder = client.get(f"/api/v1/rendering/jobs/{job_id}", headers=headers_intruder)
        assert res_intruder.status_code == 403
        assert "không có quyền" in res_intruder.json()["detail"]

        # 3. Non-existent UUID returns 404
        import uuid
        res_404 = client.get(f"/api/v1/rendering/jobs/{uuid.uuid4()}", headers=headers_owner)
        assert res_404.status_code == 404


def test_cancel_render_job(client):
    headers_owner = _get_auth_headers(client, "cancel_owner@example.com")
    headers_other = _get_auth_headers(client, "cancel_other@example.com")
    mock_task = MagicMock()

    with patch("app.tasks.rendering_tasks.render_architecture_task.delay", return_value=mock_task):
        bundle = _make_sample_bundle(client_request_id="req_cancel_001")
        create_res = client.post("/api/v1/rendering/bundles/submit", json=bundle, headers=headers_owner)
        job_id = create_res.json()["job_id"]

        # 1. Other user cannot cancel
        res_other = client.post(f"/api/v1/rendering/jobs/{job_id}/cancel", headers=headers_other)
        assert res_other.status_code == 403

        # 2. Owner cancels queued job -> CANCELLED, REFUNDED
        res_owner = client.post(f"/api/v1/rendering/jobs/{job_id}/cancel", headers=headers_owner)
        assert res_owner.status_code == 200
        data = res_owner.json()
        assert data["status"] == "CANCELLED"
        assert data["credit_status"] == "REFUNDED"


@pytest.mark.asyncio
async def test_get_render_job_output(client):
    headers_owner = _get_auth_headers(client, "output_owner@example.com")
    headers_other = _get_auth_headers(client, "output_other@example.com")
    mock_task = MagicMock()

    with patch("app.tasks.rendering_tasks.render_architecture_task.delay", return_value=mock_task):
        bundle = _make_sample_bundle(client_request_id="req_output_001")
        create_res = client.post("/api/v1/rendering/bundles/submit", json=bundle, headers=headers_owner)
        job_id = create_res.json()["job_id"]

        # 1. Output not ready (still queued) -> 400
        res_not_ready = client.get(f"/api/v1/rendering/jobs/{job_id}/output", headers=headers_owner)
        assert res_not_ready.status_code == 400

        # 2. Simulate job completion in DB
        from tests.conftest import TestSessionLocal
        from app.models.render_job import RenderJob, RenderJobStatus
        import uuid

        async with TestSessionLocal() as session:
            job = await session.get(RenderJob, uuid.UUID(job_id))
            job.status = RenderJobStatus.SUCCEEDED
            job.result_data = {
                "image_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
            }
            await session.commit()

        # 3. Other user unauthorized -> 403
        res_other = client.get(f"/api/v1/rendering/jobs/{job_id}/output", headers=headers_other)
        assert res_other.status_code == 403

        # 4. Owner downloads output -> 200, image/png
        res_owner = client.get(f"/api/v1/rendering/jobs/{job_id}/output", headers=headers_owner)
        assert res_owner.status_code == 200
        assert res_owner.headers["content-type"] == "image/png"
        assert len(res_owner.content) > 0


@pytest.mark.asyncio
async def test_render_task_durable_execution_flow(client):
    headers_owner = _get_auth_headers(client, "task_exec_owner@example.com")
    mock_task = MagicMock()

    with patch("app.tasks.rendering_tasks.render_architecture_task.delay", return_value=mock_task):
        bundle = _make_sample_bundle(client_request_id="req_task_exec_001")
        create_res = client.post("/api/v1/rendering/bundles/submit", json=bundle, headers=headers_owner)
        job_id = create_res.json()["job_id"]

    # Test executing _process_durable_job directly with mock microservice
    mock_microservice_result = {
        "status": "success",
        "job_id": f"ai_{job_id}",
        "bundle_id": f"bnd_req_task_exec_001",
        "image_url": "/static/outputs/test_render_out.png",
        "image_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "metadata": {"prompt": "Architectural test", "resolution": "1280x720"},
        "warnings": []
    }

    from app.tasks.rendering_tasks import _process_durable_job
    from app.models.render_job import RenderJob, RenderJobStatus, CreditStatus
    from tests.conftest import TestSessionLocal
    import uuid

    with patch("app.tasks.rendering_tasks.async_session_maker", TestSessionLocal), \
         patch("app.services.rendering_client.rendering_client.render_bundle_sync", return_value=mock_microservice_result):
        res = await _process_durable_job(job_id)
        assert res["status"] == "success"

        # Verify DB state transitions
        async with TestSessionLocal() as session:
            job = await session.get(RenderJob, uuid.UUID(job_id))
            assert job.status == RenderJobStatus.SUCCEEDED
            assert job.stage == "completed"
            assert job.credit_status == CreditStatus.SETTLED
            assert job.completed_at is not None
            assert job.result_data["image_url"] == "/static/outputs/test_render_out.png"



