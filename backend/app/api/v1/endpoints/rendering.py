import asyncio
import base64
from datetime import datetime, timezone
import hashlib
import io
import json
import logging
from pathlib import Path
from typing import Annotated, Optional, List, Dict, Any
import uuid

from fastapi import APIRouter, HTTPException, status, UploadFile, File, Form, Depends, Response
from fastapi.responses import StreamingResponse
from celery.result import AsyncResult
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.celery_app import celery_app
from app.core.dependencies import get_current_user_flexible
from app.db.session import get_async_session
from app.models.user import User
from app.models.render_job import RenderJob, RenderJobStatus, CreditStatus
from app.tasks.rendering_tasks import render_architecture_task
from app.services.rendering_client import rendering_client
from app.schemas.rendering import (
    PresetsCatalogResponse,
    RenderRequest,
    RenderResponse,
    RenderTaskResponse,
    RenderTaskStatus,
    GeometryMode,
    QualityTier,
    SceneBundleRequest,
    RenderJobRead,
)

logger = logging.getLogger("rendering_endpoints")

router = APIRouter(prefix="/rendering", tags=["AI Architecture Rendering"])


def _get_job_progress(status: RenderJobStatus) -> int:
    mapping = {
        RenderJobStatus.QUEUED: 5,
        RenderJobStatus.PREPARING: 25,
        RenderJobStatus.GENERATING: 65,
        RenderJobStatus.VALIDATING: 85,
        RenderJobStatus.SUCCEEDED: 100,
        RenderJobStatus.FAILED: 100,
        RenderJobStatus.CANCEL_REQUESTED: 90,
        RenderJobStatus.CANCELLED: 100,
    }
    return mapping.get(status, 0)


def _job_to_read_schema(job: RenderJob) -> RenderJobRead:
    warnings: List[str] = []
    if job.result_data and isinstance(job.result_data, dict):
        warnings = job.result_data.get("warnings", [])

    return RenderJobRead(
        job_id=str(job.id),
        client_request_id=job.client_request_id,
        bundle_id=job.bundle_id,
        status=job.status,
        stage=job.stage,
        progress=_get_job_progress(job.status),
        view_type=job.view_type,
        quality=job.quality,
        credit_cost=job.credit_cost,
        credit_status=job.credit_status,
        created_at=job.created_at,
        started_at=job.started_at,
        completed_at=job.completed_at,
        result=job.result_data,
        error=job.error_message,
        warnings=warnings,
    )


async def _save_bundle_to_disk(job_id: str, bundle_dict: dict) -> Path:
    storage_dir = Path(settings.rendering_storage_dir)
    storage_dir.mkdir(parents=True, exist_ok=True)
    bundle_file = storage_dir / f"{job_id}_bundle.json"
    content = json.dumps(bundle_dict, ensure_ascii=False)
    await asyncio.to_thread(bundle_file.write_text, content, encoding="utf-8")
    return bundle_file


# ==============================================================================
# One-Click Scene Bundle & Durable Job Endpoints (Revit Add-in Contract)
# ==============================================================================

@router.post(
    "/bundles/submit",
    response_model=RenderJobRead,
    status_code=status.HTTP_201_CREATED,
    summary="Tiếp nhận gói Scene Input Bundle từ Revit Add-in, quản lý tác vụ bền vững và đưa vào hàng đợi"
)
async def submit_scene_bundle(
    request: SceneBundleRequest,
    response: Response,
    current_user: Annotated[User, Depends(get_current_user_flexible)],
    db: Annotated[AsyncSession, Depends(get_async_session)],
):
    """
    Primary endpoint for Revit Add-in One-Click Rendering:
    1. Validates SceneBundleRequest (RGB primary + optional Edge Pass + BIM materials).
    2. Checks idempotency on (user_id, client_request_id). Returns existing job if identical; 409 if changed.
    3. Persists heavy bundle payload to disk to protect database and message broker memory.
    4. Creates durable RenderJob record with RESERVED credits.
    5. Enqueues lightweight job_id to Celery queue.
    """
    client_request_id = request.identification.client_request_id
    bundle_dict = request.model_dump(mode="json")
    bundle_json_bytes = json.dumps(bundle_dict, sort_keys=True).encode("utf-8")
    payload_hash = hashlib.sha256(bundle_json_bytes).hexdigest()

    # Idempotency Check
    existing_job = await db.scalar(
        select(RenderJob).where(
            RenderJob.user_id == current_user.id,
            RenderJob.client_request_id == client_request_id
        )
    )
    if existing_job:
        existing_hash = (existing_job.input_assets or {}).get("payload_hash")
        if existing_hash == payload_hash:
            logger.info(
                f"Idempotent hit for user={current_user.id}, client_request_id={client_request_id}. Returning job {existing_job.id}"
            )
            response.status_code = status.HTTP_200_OK
            return _job_to_read_schema(existing_job)
        else:
            logger.warning(
                f"Conflict on client_request_id={client_request_id} for user={current_user.id}: payload mismatch"
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"client_request_id '{client_request_id}' has already been submitted with different parameters."
            )

    job_id = uuid.uuid4()
    job_id_str = str(job_id)

    try:
        bundle_file = await _save_bundle_to_disk(job_id_str, bundle_dict)
    except Exception as e:
        logger.error(f"Failed to persist bundle to storage for job {job_id_str}: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Không thể lưu trữ bundle dữ liệu đầu vào."
        )

    # Sanitize bundle for DB storage (strip base64 strings so DB stays compact)
    sanitized_bundle = request.model_dump(mode="json")
    for img in sanitized_bundle.get("images", []):
        if "data_base64" in img:
            img["data_base64"] = f"[STORED_ON_DISK: {len(img['data_base64'])} chars]"

    job = RenderJob(
        id=job_id,
        user_id=current_user.id,
        client_request_id=client_request_id,
        bundle_id=request.identification.bundle_id,
        schema_version=request.identification.schema_version,
        status=RenderJobStatus.QUEUED,
        stage="queued",
        view_type=request.options.view_type.value,
        quality=request.options.quality.value,
        input_assets={
            "payload_hash": payload_hash,
            "images_count": len(request.images),
            "primary_rgb_resolution": [request.images[0].width_px, request.images[0].height_px],
            "bundle_file": str(bundle_file),
        },
        request_bundle=sanitized_bundle,
        credit_cost=1,
        credit_status=CreditStatus.RESERVED,
    )

    db.add(job)
    await db.commit()
    await db.refresh(job)

    # Enqueue task to Celery
    try:
        render_architecture_task.delay(job_id_str)
    except Exception as e:
        logger.error(f"Failed to enqueue render job {job_id_str} to Celery: {e}", exc_info=True)
        job.status = RenderJobStatus.FAILED
        job.stage = "enqueue_failed"
        job.error_message = f"Không thể đưa tác vụ vào hàng đợi Celery: {str(e)}"
        job.credit_status = CreditStatus.REFUNDED
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Không thể đưa tác vụ render vào hàng đợi: {str(e)}"
        )

    return _job_to_read_schema(job)


@router.get(
    "/jobs/{job_id}",
    response_model=RenderJobRead,
    summary="Polling kiểm tra tiến độ, trạng thái và kết quả tác vụ render"
)
async def get_render_job_status(
    job_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user_flexible)],
    db: Annotated[AsyncSession, Depends(get_async_session)],
):
    """
    Polled by Revit Add-in or Web client to inspect rendering progress.
    Enforces strict ownership isolation: users can only view their own jobs.
    """
    job = await db.get(RenderJob, job_id)
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tác vụ render không tồn tại."
        )

    if job.user_id != current_user.id and not current_user.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền truy cập tác vụ render này."
        )

    return _job_to_read_schema(job)


@router.post(
    "/jobs/{job_id}/cancel",
    response_model=RenderJobRead,
    summary="Yêu cầu hủy tác vụ render đang xử lý"
)
async def cancel_render_job(
    job_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user_flexible)],
    db: Annotated[AsyncSession, Depends(get_async_session)],
):
    """
    Cancels an in-flight or queued render job.
    Releases reserved credits and transitions the job safely without killing workers.
    """
    job = await db.get(RenderJob, job_id)
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tác vụ render không tồn tại."
        )

    if job.user_id != current_user.id and not current_user.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền hủy tác vụ render này."
        )

    if job.status in (RenderJobStatus.SUCCEEDED, RenderJobStatus.FAILED, RenderJobStatus.CANCELLED):
        return _job_to_read_schema(job)

    if job.status in (RenderJobStatus.QUEUED, RenderJobStatus.PREPARING):
        job.status = RenderJobStatus.CANCELLED
        job.stage = "cancelled"
        job.credit_status = CreditStatus.REFUNDED
        job.cancelled_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(job)
    else:
        # If already generating or validating, request cancellation so worker exits before settling credits
        job.status = RenderJobStatus.CANCEL_REQUESTED
        job.stage = "cancelling"
        job.cancelled_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(job)

    return _job_to_read_schema(job)


@router.get(
    "/jobs/{job_id}/output",
    summary="Tải hoặc stream ảnh render đầu ra an toàn theo quyền sở hữu"
)
async def get_render_job_output(
    job_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user_flexible)],
    db: Annotated[AsyncSession, Depends(get_async_session)],
):
    """
    Streams the finished rendering output directly to the Revit Add-in or client.
    Guarantees that unauthorized users cannot download outputs of other users.
    """
    job = await db.get(RenderJob, job_id)
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tác vụ render không tồn tại."
        )

    if job.user_id != current_user.id and not current_user.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền tải ảnh của tác vụ này."
        )

    if job.status != RenderJobStatus.SUCCEEDED or not job.result_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tác vụ chưa hoàn thành hoặc không có ảnh kết quả."
        )

    # 1. Base64 payload in result
    if "image_base64" in job.result_data and job.result_data["image_base64"]:
        raw_b64 = job.result_data["image_base64"]
        if "," in raw_b64:
            raw_b64 = raw_b64.split(",", 1)[1]
        try:
            img_bytes = base64.b64decode(raw_b64)
            return StreamingResponse(io.BytesIO(img_bytes), media_type="image/png")
        except Exception as e:
            logger.error(f"Failed to decode base64 output for job {job_id}: {e}")

    # 2. Proxy from microservice URL
    url = job.result_data.get("image_url") or job.result_data.get("rendered_image_url")
    if url:
        filename = Path(url).name
        target_url = f"{rendering_client.base_url}/static/outputs/{filename}"
        client = httpx.AsyncClient(timeout=30.0)
        try:
            req = client.build_request("GET", target_url)
            resp = await client.send(req, stream=True)
            if resp.status_code == 404:
                await resp.aclose()
                await client.aclose()
                raise HTTPException(status_code=404, detail="Ảnh render không tồn tại hoặc đã hết hạn.")

            async def stream_generator():
                try:
                    async for chunk in resp.aiter_bytes():
                        yield chunk
                finally:
                    await resp.aclose()
                    await client.aclose()

            content_type = resp.headers.get("content-type", "image/png")
            return StreamingResponse(stream_generator(), media_type=content_type)
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Failed to proxy image {filename}: {e}", exc_info=True)
            raise HTTPException(status_code=502, detail=f"Lỗi khi tải ảnh từ AI microservice: {str(e)}")

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Không tìm thấy đường dẫn hoặc dữ liệu ảnh trong kết quả render."
    )


# ==============================================================================
# Legacy & Auxiliary Endpoints (Preserved for compatibility)
# ==============================================================================

@router.get("/presets", response_model=PresetsCatalogResponse, summary="Lấy danh mục presets, archetypes và các phần khóa bất biến")
async def get_rendering_presets():
    """Returns the catalog of architectural presets, styles, materials, and immutable preservation elements."""
    try:
        return await rendering_client.get_presets()
    except Exception as e:
        logger.error(f"Failed to fetch rendering presets from microservice: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Không thể kết nối tới AI Rendering Microservice: {str(e)}"
        )


@router.post("/render", response_model=RenderTaskResponse, summary="Đẩy tác vụ render kiến trúc vào hàng đợi Celery (Bất đồng bộ)")
async def submit_render_task(request: RenderRequest):
    """
    Legacy asynchronous render endpoint.
    Enqueues task to Celery with Redis broker and returns task_id for progress polling.
    """
    try:
        task = render_architecture_task.delay(request.model_dump(mode="json"))
        return RenderTaskResponse(
            task_id=task.id,
            status=RenderTaskStatus.PENDING,
            progress=0,
            message="Yêu cầu render đã được tiếp nhận và đưa vào hàng đợi xử lý."
        )
    except Exception as e:
        logger.error(f"Failed to enqueue rendering task to Redis/Celery: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Không thể đưa tác vụ vào hàng đợi: {str(e)}"
        )


@router.post("/render/sync", response_model=RenderResponse, summary="Render kiến trúc trực tiếp (Đồng bộ chờ kết quả)")
async def render_synchronous(request: RenderRequest):
    """Legacy synchronous direct render option."""
    try:
        return await rendering_client.render_json(request)
    except Exception as e:
        logger.error(f"Synchronous render failed: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Quá trình render thất bại: {str(e)}"
        )


@router.post("/render/upload", response_model=RenderTaskResponse, summary="Tải file ảnh lên và đẩy vào hàng đợi render Celery")
async def upload_and_enqueue_render(
    file: Annotated[UploadFile, File(description="File ảnh Revit 3D view (.png, .jpg, .jpeg, .webp)")],
    view_type: Annotated[Optional[str], Form(description="Loại phối cảnh: 'exterior' hoặc 'interior'")] = "exterior",
    archetype: Annotated[Optional[str], Form(description="Gói phong cách 1-chạm")] = None,
    style: Annotated[Optional[str], Form(description="Mã phong cách kiến trúc")] = "vietnam_modern_luxury_villa",
    lighting: Annotated[Optional[str], Form(description="Mã ánh sáng & thời tiết")] = "tropical_sunlight",
    material_mood: Annotated[Optional[str], Form(description="Mã mood vật liệu PBR")] = None,
    environment_context: Annotated[Optional[str], Form(description="Mã bối cảnh & cảnh quan")] = None,
    camera_perspective: Annotated[Optional[str], Form(description="Mã góc máy")] = "match_input_view",
    geometry_mode: Annotated[GeometryMode, Form(description="Chế độ bảo toàn hình học")] = GeometryMode.STRICT,
    quality: Annotated[QualityTier, Form(description="Cấp chất lượng")] = QualityTier.PREVIEW_1K,
    preservation_elements: Annotated[Optional[str], Form(description="Danh sách phần khóa bất biến phân tách dấu phẩy hoặc JSON array")] = None,
    quick_tags: Annotated[Optional[str], Form(description="Danh sách thẻ tính năng bổ trợ")] = None,
    custom_prompt: Annotated[Optional[str], Form(description="Ghi chú thêm tùy chọn của KTS")] = None,
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File tải lên phải là định dạng hình ảnh hợp lệ (PNG, JPEG, WEBP)."
        )

    try:
        file_bytes = await file.read()
        if len(file_bytes) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File ảnh rỗng."
            )

        b64_str = f"data:{file.content_type};base64,{base64.b64encode(file_bytes).decode('utf-8')}"

        tag_list: Optional[List[str]] = None
        if quick_tags and quick_tags.strip():
            tag_list = [t.strip() for t in quick_tags.split(",") if t.strip()]

        preservation_list: Optional[List[str]] = None
        if preservation_elements and preservation_elements.strip():
            if preservation_elements.strip().startswith("["):
                try:
                    preservation_list = json.loads(preservation_elements.strip())
                except Exception:
                    preservation_list = [p.strip() for p in preservation_elements.split(",") if p.strip()]
            else:
                preservation_list = [p.strip() for p in preservation_elements.split(",") if p.strip()]

        request = RenderRequest(
            image_base64=b64_str,
            view_type=view_type,
            archetype=archetype,
            style=style,
            lighting=lighting,
            material_mood=material_mood,
            environment_context=environment_context,
            camera_perspective=camera_perspective,
            geometry_mode=geometry_mode,
            quality=quality,
            preservation_elements=preservation_list if preservation_list is not None else ["lock_structure", "lock_roof", "lock_fenestration", "lock_camera"],
            quick_tags=tag_list,
            custom_prompt=custom_prompt
        )

        task = render_architecture_task.delay(request.model_dump(mode="json"))
        return RenderTaskResponse(
            task_id=task.id,
            status=RenderTaskStatus.PENDING,
            progress=0,
            message="Ảnh đã tải lên thành công và tác vụ render đã được đưa vào hàng đợi."
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to process render upload: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi xử lý file và hàng đợi: {str(e)}"
        )


@router.get("/tasks/{task_id}", response_model=RenderTaskResponse, summary="Polling kiểm tra tiến độ và kết quả tác vụ render (Legacy)")
async def get_task_status(task_id: str):
    """Checks the status and progress of a rendering task from the Celery Redis backend."""
    task_result = AsyncResult(task_id, app=celery_app)
    state = task_result.state

    if state == "PENDING":
        return RenderTaskResponse(
            task_id=task_id,
            status=RenderTaskStatus.PENDING,
            progress=0,
            message="Tác vụ đang chờ trong hàng đợi..."
        )
    elif state == "PROCESSING":
        meta = task_result.info if isinstance(task_result.info, dict) else {}
        return RenderTaskResponse(
            task_id=task_id,
            status=RenderTaskStatus.PROCESSING,
            progress=meta.get("progress", 30),
            message=meta.get("message", "Đang tiến hành xử lý render...")
        )
    elif state == "SUCCESS":
        result_data = task_result.result
        render_resp = None
        if isinstance(result_data, dict):
            render_resp = RenderResponse.model_validate(result_data)
        return RenderTaskResponse(
            task_id=task_id,
            status=RenderTaskStatus.SUCCESS,
            progress=100,
            message="Quá trình render hoàn tất thành công!",
            result=render_resp
        )
    elif state == "FAILURE":
        return RenderTaskResponse(
            task_id=task_id,
            status=RenderTaskStatus.FAILURE,
            progress=100,
            message="Quá trình render thất bại.",
            error=str(task_result.result)
        )
    else:
        return RenderTaskResponse(
            task_id=task_id,
            status=RenderTaskStatus.PROCESSING,
            progress=50,
            message=f"Trạng thái hiện tại: {state}"
        )


@router.get("/outputs/{filename}", summary="Proxy stream ảnh render trực tiếp từ AI microservice (Legacy)")
async def proxy_rendered_image(filename: str):
    """Proxies and streams the rendered image from the AI microservice storage."""
    target_url = f"{rendering_client.base_url}/static/outputs/{filename}"
    client = httpx.AsyncClient(timeout=30.0)
    try:
        req = client.build_request("GET", target_url)
        resp = await client.send(req, stream=True)
        if resp.status_code == 404:
            await resp.aclose()
            await client.aclose()
            raise HTTPException(status_code=404, detail="Ảnh render không tồn tại hoặc đã hết hạn.")

        async def stream_generator():
            try:
                async for chunk in resp.aiter_bytes():
                    yield chunk
            finally:
                await resp.aclose()
                await client.aclose()

        content_type = resp.headers.get("content-type", "image/png")
        return StreamingResponse(stream_generator(), media_type=content_type)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to proxy image {filename}: {e}", exc_info=True)
        raise HTTPException(status_code=502, detail=f"Lỗi khi tải ảnh từ AI microservice: {str(e)}")


@router.get("/health", summary="Kiểm tra trạng thái kết nối tới AI Microservice và Redis Broker")
async def check_rendering_subsystem_health():
    """Health check for AI rendering microservice and Redis task queue."""
    ai_status = "unavailable"
    ai_details = {}
    try:
        ai_details = await rendering_client.get_health()
        ai_status = "healthy"
    except Exception as e:
        ai_details = {"error": str(e)}

    redis_status = "unavailable"
    try:
        import redis
        r = redis.from_url(settings.redis_url)
        if r.ping():
            redis_status = "healthy"
    except Exception as e:
        redis_status = f"unhealthy: {str(e)}"

    return {
        "subsystem": "ai_architecture_rendering",
        "redis_broker": redis_status,
        "ai_microservice": ai_status,
        "ai_microservice_url": rendering_client.base_url,
        "details": ai_details
    }

