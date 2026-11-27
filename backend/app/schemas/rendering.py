from datetime import datetime
from enum import Enum
from typing import Optional, List, Dict, Any, Literal
import time
import uuid
from pydantic import BaseModel, Field, ConfigDict, model_validator


class ViewType(str, Enum):
    AUTO = "auto"
    INTERIOR = "interior"
    EXTERIOR = "exterior"
    UNKNOWN = "unknown"


class GeometryMode(str, Enum):
    STRICT = "strict"
    BALANCED = "balanced"
    STAGED = "staged"
    CREATIVE = "creative"


class QualityTier(str, Enum):
    PREVIEW_1K = "preview_1k"
    FINAL_2K = "final_2k"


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


# ==============================================================================
# Versioned Scene Input Bundle (RevitAPP One-Click Rendering Contract v1.0.0)
# ==============================================================================

class BundleViewType(str, Enum):
    AUTO = "auto"
    INTERIOR = "interior"
    EXTERIOR = "exterior"
    UNKNOWN = "unknown"


class Vector3D(BaseModel):
    model_config = ConfigDict(extra="forbid")
    x: float
    y: float
    z: float


class CameraParameters(BaseModel):
    model_config = ConfigDict(extra="forbid")
    projection_type: Literal["perspective", "orthographic"] = "perspective"
    eye: Optional[Vector3D] = None
    target_or_direction: Optional[Vector3D] = None
    up_vector: Optional[Vector3D] = None
    fov_degrees: Optional[float] = Field(default=None, ge=1.0, le=170.0)
    aspect_ratio: Optional[float] = Field(default=None, gt=0.0)
    width_px: int = Field(default=1280, ge=64, le=4096)
    height_px: int = Field(default=720, ge=64, le=4096)
    unit: Literal["millimeters", "meters", "feet", "inches"] = "millimeters"
    crop_box_active: bool = False
    section_box_active: bool = False


class ImageRole(str, Enum):
    PRIMARY_RGB = "primary_rgb"
    EDGE_PASS = "edge_pass"
    REFERENCE_STYLE = "reference_style"
    REFERENCE_PREVIOUS = "reference_previous"


class ImagePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: ImageRole
    mime_type: Literal["image/png", "image/jpeg", "image/webp"] = "image/png"
    width_px: int = Field(default=1280, ge=64, le=4096)
    height_px: int = Field(default=720, ge=64, le=4096)
    data_base64: str = Field(min_length=1)
    description: Optional[str] = Field(default=None, max_length=500)


class BIMMaterialItem(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    material_id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=256)
    category: Optional[str] = Field(default=None, max_length=128)
    color_rgb: Optional[List[int]] = None
    transparency: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    roughness: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    is_surface_finish: bool = True
    confidence: Literal["high", "medium", "low", "candidate"] = "high"


class BIMContext(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    materials: List[BIMMaterialItem] = Field(default_factory=list, max_length=100)
    categories_present: List[str] = Field(default_factory=list, max_length=50)
    element_count_hint: Optional[int] = Field(default=None, ge=0)
    level_count_hint: Optional[int] = Field(default=None, ge=0)


class SceneIdentification(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    schema_version: Literal["1.0.0"] = "1.0.0"
    bundle_id: str = Field(min_length=1, max_length=128)
    client_request_id: str = Field(min_length=1, max_length=128)
    revit_version: Optional[str] = Field(default=None, max_length=64)
    addin_version: Optional[str] = Field(default=None, max_length=64)
    document_id: Optional[str] = Field(default=None, max_length=128)
    document_title: Optional[str] = Field(default=None, max_length=256)
    view_id: Optional[str] = Field(default=None, max_length=128)
    view_unique_id: Optional[str] = Field(default=None, max_length=128)
    view_name: Optional[str] = Field(default=None, max_length=256)
    timestamp: Optional[str] = Field(default=None, max_length=64)


class SceneBundleOptions(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    view_type: BundleViewType = BundleViewType.AUTO
    geometry_mode: GeometryMode = GeometryMode.STRICT
    quality: QualityTier = QualityTier.PREVIEW_1K
    style_preset: Optional[str] = None
    lighting_preset: Optional[str] = None
    material_mood: Optional[str] = None
    preservation_elements: List[str] = Field(
        default_factory=lambda: [
            "lock_structure",
            "lock_roof",
            "lock_fenestration",
            "lock_camera",
            "lock_geometric_fidelity",
        ]
    )
    preservation_notes: Optional[str] = Field(default=None, max_length=2000)
    custom_prompt: Optional[str] = Field(default=None, max_length=2000)
    reference_render_id: Optional[str] = Field(default=None, pattern=r"^rnd_[0-9]{8}_[0-9]{6}_[0-9a-f]{8}$")


class SceneBundleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    identification: SceneIdentification
    camera: CameraParameters
    images: List[ImagePayload] = Field(..., min_length=1, max_length=5)
    bim_context: Optional[BIMContext] = None
    options: SceneBundleOptions = Field(default_factory=SceneBundleOptions)

    @model_validator(mode="after")
    def validate_bundle(self):
        rgb_images = [img for img in self.images if img.role == ImageRole.PRIMARY_RGB]
        if len(rgb_images) != 1:
            raise ValueError("SceneBundleRequest phải chứa đúng 1 ảnh primary_rgb.")
        primary_rgb = rgb_images[0]

        edge_passes = [img for img in self.images if img.role == ImageRole.EDGE_PASS]
        if len(edge_passes) > 1:
            raise ValueError("SceneBundleRequest chỉ được chứa tối đa 1 ảnh edge_pass.")
        if edge_passes:
            edge = edge_passes[0]
            if edge.width_px != primary_rgb.width_px or edge.height_px != primary_rgb.height_px:
                raise ValueError("Kích thước edge_pass phải trùng khớp hoàn toàn với primary_rgb.")

        references = [img for img in self.images if img.role in (ImageRole.REFERENCE_STYLE, ImageRole.REFERENCE_PREVIOUS)]
        if len(references) > 2:
            raise ValueError("Tối đa 2 ảnh reference.")
        return self


class SceneBundleResponse(BaseModel):
    status: Literal["success", "mock"]
    job_id: str
    bundle_id: str
    image_url: str
    image_base64: Optional[str] = None
    metadata: Dict[str, Any]
    warnings: List[str] = Field(default_factory=list)


class RenderJobRead(BaseModel):
    job_id: str
    client_request_id: str
    bundle_id: Optional[str] = None
    status: RenderJobStatus
    stage: str
    progress: int = 0
    view_type: str
    quality: str
    credit_cost: int
    credit_status: CreditStatus
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    warnings: List[str] = Field(default_factory=list)


# ==============================================================================
# Legacy Catalog & Preset Items (Preserved for compatibility)
# ==============================================================================

class PresetItem(BaseModel):
    id: str
    name_vi: str
    name_en: str = ""
    view_type: str = "both"
    description: str = ""
    prompt_hint: str = ""


class ArchetypeItem(BaseModel):
    id: str
    name_vi: str
    name_en: str = ""
    view_type: str
    description: str = ""
    style: str
    lighting: str
    material_mood: Optional[str] = None
    environment_context: Optional[str] = None
    default_tags: List[str] = Field(default_factory=list)
    prompt_summary: str = ""


class PreservationItem(BaseModel):
    id: str
    name_vi: str
    name_en: str = ""
    description: str = ""
    target_element: str = ""
    prompt_hint: str = ""


class QuickTagItem(BaseModel):
    id: str
    name_vi: str
    name_en: str = ""
    view_type: str = "both"
    prompt_hint: str = ""


class PresetsCatalogResponse(BaseModel):
    archetypes: List[ArchetypeItem]
    view_types: List[PresetItem]
    interior_styles: List[PresetItem]
    exterior_styles: List[PresetItem]
    lighting_presets: List[PresetItem]
    material_presets: List[PresetItem]
    wall_materials: List[PresetItem] = Field(default_factory=list)
    floor_materials: List[PresetItem] = Field(default_factory=list)
    ceiling_materials: List[PresetItem] = Field(default_factory=list)
    door_materials: List[PresetItem] = Field(default_factory=list)
    trim_materials: List[PresetItem] = Field(default_factory=list)
    context_presets: List[PresetItem]
    camera_perspectives: List[PresetItem]
    geometry_modes: List[PresetItem]
    preservation_elements: List[PreservationItem]
    quick_tags: List[QuickTagItem]


class RenderRequest(BaseModel):
    """Payload for rendering via JSON Base64."""
    image_base64: str = Field(..., description="Chuỗi base64 của ảnh Revit 3D View")
    view_type: Optional[str] = Field(default="exterior", description="Loại phối cảnh: 'exterior' hoặc 'interior'")
    archetype: Optional[str] = Field(default=None, description="Gói phong cách 1-chạm tùy chọn")
    style: Optional[str] = Field(default="vietnam_modern_luxury_villa", description="Mã phong cách kiến trúc từ dropdown")
    lighting: Optional[str] = Field(default="tropical_sunlight", description="Mã ánh sáng & thời tiết từ dropdown")
    material_mood: Optional[str] = Field(default=None, description="Mã mood vật liệu PBR tùy chọn")
    environment_context: Optional[str] = Field(default=None, description="Mã bối cảnh & cảnh quan từ dropdown")
    camera_perspective: Optional[str] = Field(default="match_input_view", description="Mã góc máy hoặc 'match_input_view'")
    geometry_mode: GeometryMode = Field(default=GeometryMode.STRICT, description="Chế độ bảo toàn hình học BIM")
    quality: QualityTier = Field(default=QualityTier.PREVIEW_1K, description="Cấp chất lượng render")
    preservation_elements: Optional[List[str]] = Field(
        default_factory=lambda: ["lock_structure", "lock_roof", "lock_fenestration", "lock_camera", "lock_geometric_fidelity"],
        description="Danh sách phần khóa bất biến"
    )
    quick_tags: Optional[List[str]] = Field(default=None, description="Danh sách thẻ tính năng bổ trợ")
    revit_metadata: Optional[Dict[str, Any]] = Field(default=None, description="Metadata từ Revit")
    custom_prompt: Optional[str] = Field(default=None, description="Ghi chú thêm tùy chọn của KTS")
    wall_material: Optional[str] = Field(default=None, description="Vật liệu tường")
    floor_material: Optional[str] = Field(default=None, description="Vật liệu sàn")
    ceiling_material: Optional[str] = Field(default=None, description="Vật liệu trần")
    door_material: Optional[str] = Field(default=None, description="Vật liệu cửa")
    trim_material: Optional[str] = Field(default=None, description="Vật liệu chỉ/trang trí")


class RenderMetadata(BaseModel):
    render_id: str
    view_type: str
    archetype: Optional[str] = None
    style: str
    lighting: str
    material_mood: Optional[str] = None
    wall_material: Optional[str] = None
    floor_material: Optional[str] = None
    ceiling_material: Optional[str] = None
    door_material: Optional[str] = None
    trim_material: Optional[str] = None
    environment_context: Optional[str] = None
    camera_perspective: Optional[str] = None
    geometry_mode: str
    quality: str
    preservation_elements: List[str] = Field(default_factory=list)
    quick_tags: List[str] = Field(default_factory=list)
    prompt_used: str
    duration_seconds: float
    dimensions: Dict[str, int]
    provider: str
    model: str
    scene_analysis: Optional[Dict[str, Any]] = None


class RenderResponse(BaseModel):
    status: str = Field(default="success", description="Trạng thái render (success / error)")
    render_id: str = Field(..., description="Mã định danh duy nhất của lượt render")
    image_url: str = Field(..., description="Đường dẫn HTTP trực tiếp để xem/tải ảnh kết quả")
    image_base64: Optional[str] = Field(default=None, description="Chuỗi base64 của ảnh kết quả")
    metadata: RenderMetadata = Field(..., description="Thông tin chi tiết về quá trình render")


class RenderTaskStatus(str, Enum):
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    SUCCESS = "SUCCESS"
    FAILURE = "FAILURE"


class RenderTaskResponse(BaseModel):
    task_id: str = Field(..., description="ID định danh tác vụ trong hàng đợi Celery")
    status: RenderTaskStatus = Field(..., description="Trạng thái xử lý của tác vụ")
    progress: int = Field(default=0, description="Tiến độ hoàn thành (0 - 100%)")
    message: Optional[str] = Field(default=None, description="Thông điệp trạng thái hiện tại")
    result: Optional[RenderResponse] = Field(default=None, description="Kết quả render khi task hoàn tất thành công")
    error: Optional[str] = Field(default=None, description="Chi tiết lỗi nếu task thất bại")


def convert_legacy_request_to_bundle(req: RenderRequest, client_request_id: str) -> SceneBundleRequest:
    """Adapter: Converts legacy single-image RenderRequest to a standard SceneBundleRequest."""
    bundle_id = f"bnd_leg_{uuid.uuid4().hex[:12]}"

    mime: Literal["image/png", "image/jpeg", "image/webp"] = "image/png"
    clean_b64 = req.image_base64
    if req.image_base64.startswith("data:"):
        header, clean_b64 = req.image_base64.split(",", 1)
        if "image/jpeg" in header or "image/jpg" in header:
            mime = "image/jpeg"
        elif "image/webp" in header:
            mime = "image/webp"

    vt = BundleViewType.EXTERIOR
    if req.view_type == "interior":
        vt = BundleViewType.INTERIOR
    elif req.view_type in ("auto", "unknown"):
        vt = BundleViewType.AUTO

    view_name = None
    if req.revit_metadata and isinstance(req.revit_metadata, dict):
        view_name = req.revit_metadata.get("view_name")

    # Build basic BIM materials from legacy flat material fields
    materials = []
    for field_name in ("wall", "floor", "ceiling", "door", "trim"):
        val = getattr(req, f"{field_name}_material", None)
        if val:
            materials.append(
                BIMMaterialItem(
                    material_id=f"mat_{field_name}",
                    name=str(val),
                    category=field_name.capitalize(),
                )
            )

    return SceneBundleRequest(
        identification=SceneIdentification(
            bundle_id=bundle_id,
            client_request_id=client_request_id,
            view_name=view_name,
            timestamp=str(int(time.time())),
        ),
        camera=CameraParameters(
            projection_type="perspective",
            width_px=1280,
            height_px=720,
        ),
        images=[
            ImagePayload(
                role=ImageRole.PRIMARY_RGB,
                mime_type=mime,
                width_px=1280,
                height_px=720,
                data_base64=clean_b64,
            )
        ],
        bim_context=BIMContext(materials=materials) if materials else None,
        options=SceneBundleOptions(
            view_type=vt,
            geometry_mode=GeometryMode.STRICT if req.geometry_mode == GeometryMode.STRICT else GeometryMode.BALANCED,
            quality=req.quality,
            style_preset=req.style,
            lighting_preset=req.lighting,
            material_mood=req.material_mood,
            preservation_elements=req.preservation_elements or [
                "lock_structure",
                "lock_roof",
                "lock_fenestration",
                "lock_camera",
                "lock_geometric_fidelity",
            ],
            custom_prompt=req.custom_prompt,
        ),
    )
