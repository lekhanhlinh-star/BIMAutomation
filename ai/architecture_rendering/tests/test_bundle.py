import base64
import io
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.core.config import settings
from app.schemas.render import (
    SceneBundleRequest,
    SceneIdentification,
    CameraParameters,
    ImagePayload,
    ImageRole,
    BIMContext,
    BIMMaterialItem,
    SceneBundleOptions,
    BundleViewType,
    GeometryMode,
    QualityTier,
)
from app.core.prompts import build_scene_bundle_render_prompt


def make_dummy_png_base64(width=320, height=240, color="white"):
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode("utf-8")


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "INPUTS_DIR", str(tmp_path / "inputs"))
    monkeypatch.setattr(settings, "OUTPUTS_DIR", str(tmp_path / "outputs"))
    monkeypatch.setattr(settings, "MOCK_RENDER_ENABLED", True)
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_bundle_prompt_compilation_with_bim_materials_and_edge():
    bundle = SceneBundleRequest(
        identification=SceneIdentification(
            bundle_id="bnd_test_001",
            client_request_id="req_001",
            view_name="{3D - Living Room}",
        ),
        camera=CameraParameters(
            projection_type="perspective",
            width_px=1280,
            height_px=720,
            fov_degrees=60.0,
            section_box_active=True,
        ),
        images=[
            ImagePayload(
                role=ImageRole.PRIMARY_RGB,
                width_px=1280,
                height_px=720,
                data_base64=make_dummy_png_base64(1280, 720),
            ),
            ImagePayload(
                role=ImageRole.EDGE_PASS,
                width_px=1280,
                height_px=720,
                data_base64=make_dummy_png_base64(1280, 720, "black"),
            ),
        ],
        bim_context=BIMContext(
            materials=[
                BIMMaterialItem(
                    material_id="mat_1",
                    name="Wood - Walnut Flooring",
                    category="Floors",
                    color_rgb=[120, 80, 50],
                ),
                BIMMaterialItem(
                    material_id="mat_2",
                    name="Glass - Clear Double Glazing",
                    category="Windows",
                    transparency=0.85,
                ),
            ]
        ),
        options=SceneBundleOptions(
            view_type=BundleViewType.AUTO,
            geometry_mode=GeometryMode.STRICT,
            quality=QualityTier.PREVIEW_1K,
        ),
    )

    prompt = build_scene_bundle_render_prompt(bundle)
    assert "IMAGE 2: STRUCTURAL EDGE AND LINEWORK PASS" in prompt
    assert "Wood - Walnut Flooring" in prompt
    assert "Glass - Clear Double Glazing" in prompt
    assert "CAMERA AND FRAMING CONSTRAINTS" in prompt
    assert "Projection: perspective" in prompt
    assert "ARCHITECTURAL SCENE (NEUTRAL VIEWPORT)" in prompt


def test_bundle_validation_dimension_mismatch():
    with pytest.raises(ValueError, match="Kích thước edge_pass phải trùng khớp"):
        SceneBundleRequest(
            identification=SceneIdentification(
                bundle_id="bnd_test_002",
                client_request_id="req_002",
            ),
            camera=CameraParameters(
                projection_type="perspective",
                width_px=1280,
                height_px=720,
            ),
            images=[
                ImagePayload(
                    role=ImageRole.PRIMARY_RGB,
                    width_px=1280,
                    height_px=720,
                    data_base64=make_dummy_png_base64(1280, 720),
                ),
                ImagePayload(
                    role=ImageRole.EDGE_PASS,
                    width_px=800,
                    height_px=600,
                    data_base64=make_dummy_png_base64(800, 600),
                ),
            ],
        )


def test_bundle_render_endpoint_mock(client):
    payload = {
        "identification": {
            "schema_version": "1.0.0",
            "bundle_id": "bnd_mock_123",
            "client_request_id": "req_mock_123",
            "document_title": "Project_Tower_A.rvt",
            "view_name": "{3D - Perspective 1}",
        },
        "camera": {
            "projection_type": "perspective",
            "width_px": 320,
            "height_px": 240,
            "fov_degrees": 55.0,
            "unit": "millimeters",
        },
        "images": [
            {
                "role": "primary_rgb",
                "mime_type": "image/png",
                "width_px": 320,
                "height_px": 240,
                "data_base64": make_dummy_png_base64(320, 240),
            },
            {
                "role": "edge_pass",
                "mime_type": "image/png",
                "width_px": 320,
                "height_px": 240,
                "data_base64": make_dummy_png_base64(320, 240, "black"),
            },
        ],
        "bim_context": {
            "materials": [
                {
                    "material_id": "m1",
                    "name": "White Stucco Wall",
                    "category": "Walls",
                    "color_rgb": [245, 245, 240],
                }
            ],
            "categories_present": ["Walls", "Windows"],
        },
        "options": {
            "view_type": "auto",
            "geometry_mode": "strict",
            "quality": "preview_1k",
        },
    }

    resp = client.post("/api/v1/render/bundle", json=payload)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["status"] == "mock"
    assert data["bundle_id"] == "bnd_mock_123"
    assert "image_url" in data
    assert any("Edge pass" in w for w in data["warnings"])
