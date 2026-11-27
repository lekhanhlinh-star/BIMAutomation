import asyncio
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
from typing import Dict, Any, Union
import uuid
import httpx

from app.core.celery_app import celery_app
from app.core.config import settings
from app.db.session import async_session_maker
from app.models.render_job import RenderJob, RenderJobStatus, CreditStatus
from app.services.rendering_client import rendering_client

logger = logging.getLogger("rendering_tasks")


async def _process_durable_job(job_id_str: str) -> Dict[str, Any]:
    """
    Executes the rendering task for a durable RenderJob record:
    1. Checks cancellation.
    2. Transitions state: PREPARING -> GENERATING -> VALIDATING -> SUCCEEDED.
    3. Settles or refunds credits transactionally.
    """
    job_uuid = uuid.UUID(job_id_str)

    async with async_session_maker() as db:
        if settings.database_url.startswith("sqlite"):
            from sqlalchemy import text
            await db.execute(text("PRAGMA busy_timeout=10000;"))

        job = await db.get(RenderJob, job_uuid)
        if not job:
            logger.error(f"[{job_id_str}] RenderJob not found in database.")
            return {"error": "RenderJob not found"}

        if job.status in (RenderJobStatus.CANCELLED, RenderJobStatus.CANCEL_REQUESTED):
            logger.info(f"[{job_id_str}] Job cancelled prior to execution.")
            job.status = RenderJobStatus.CANCELLED
            job.stage = "cancelled"
            job.credit_status = CreditStatus.REFUNDED
            job.cancelled_at = datetime.now(timezone.utc)
            await db.commit()
            return {"status": "CANCELLED"}

        # State: PREPARING
        job.status = RenderJobStatus.PREPARING
        job.stage = "preparing"
        job.started_at = datetime.now(timezone.utc)
        await db.commit()

        # Load bundle payload from storage
        storage_dir = Path(settings.rendering_storage_dir)
        bundle_file = storage_dir / f"{job_id_str}_bundle.json"
        if bundle_file.exists():
            bundle_dict = json.loads(bundle_file.read_text(encoding="utf-8"))
        elif job.request_bundle:
            bundle_dict = job.request_bundle
        else:
            raise ValueError("No bundle data available for rendering.")

        # Re-check cancellation before provider dispatch
        await db.refresh(job)
        if job.status == RenderJobStatus.CANCEL_REQUESTED:
            logger.info(f"[{job_id_str}] Job cancellation requested before provider call.")
            job.status = RenderJobStatus.CANCELLED
            job.stage = "cancelled"
            job.credit_status = CreditStatus.REFUNDED
            job.cancelled_at = datetime.now(timezone.utc)
            await db.commit()
            return {"status": "CANCELLED"}

        # State: GENERATING
        job.status = RenderJobStatus.GENERATING
        job.stage = "generating"
        await db.commit()

    # Call AI Microservice synchronously (outside DB transaction)
    logger.info(f"[{job_id_str}] Dispatching bundle to AI microservice...")
    result = rendering_client.render_bundle_sync(bundle_dict)

    # State: VALIDATING -> SUCCEEDED
    async with async_session_maker() as db:
        job = await db.get(RenderJob, job_uuid)
        if not job:
            return result

        # Check race with cancellation
        if job.status == RenderJobStatus.CANCEL_REQUESTED:
            logger.warning(f"[{job_id_str}] Cancellation requested during generation. Marking CANCELLED.")
            job.status = RenderJobStatus.CANCELLED
            job.stage = "cancelled"
            job.credit_status = CreditStatus.REFUNDED
            job.cancelled_at = datetime.now(timezone.utc)
            await db.commit()
            return {"status": "CANCELLED"}

        job.status = RenderJobStatus.VALIDATING
        job.stage = "validating"
        await db.commit()

        # Mark SUCCEEDED and settle credits
        job.status = RenderJobStatus.SUCCEEDED
        job.stage = "completed"
        job.result_data = result
        job.credit_status = CreditStatus.SETTLED
        job.completed_at = datetime.now(timezone.utc)
        await db.commit()
        logger.info(f"[{job_id_str}] Durable render job completed successfully!")

    return result


@celery_app.task(
    bind=True,
    name="app.tasks.rendering_tasks.render_architecture_task",
    max_retries=2,
    default_retry_delay=5
)
def render_architecture_task(self, payload: Union[str, Dict[str, Any]]) -> Dict[str, Any]:
    """
    Celery background worker task for architectural rendering:
    - If payload is a string or contains job_id, processes the durable RenderJob.
    - If payload is a legacy dict without job_id, falls back to direct json rendering.
    """
    task_id = self.request.id
    logger.info(f"[{task_id}] Received architectural rendering task...")

    job_id = None
    if isinstance(payload, str):
        job_id = payload
    elif isinstance(payload, dict) and "job_id" in payload:
        job_id = payload["job_id"]

    try:
        if job_id:
            # Durable RenderJob flow
            self.update_state(state="PROCESSING", meta={"progress": 20, "message": "Đang chuẩn bị dữ liệu hình học và bối cảnh..."})
            result = asyncio.run(_process_durable_job(job_id))
            self.update_state(state="SUCCESS", meta={"progress": 100, "message": "Quá trình render hoàn tất."})
            return result
        else:
            # Legacy direct request_dict flow
            self.update_state(state="PROCESSING", meta={"progress": 30, "message": "Đang kết nối AI Rendering Microservice..."})
            result = rendering_client.render_json_sync(payload)
            self.update_state(state="SUCCESS", meta={"progress": 100, "message": "Quá trình render hoàn tất."})
            return result

    except Exception as exc:
        logger.error(f"[{task_id}] Rendering task failed: {exc}", exc_info=True)

        # Mark DB job as failed if job_id exists
        if job_id:
            try:
                async def _mark_failed():
                    async with async_session_maker() as db:
                        j = await db.get(RenderJob, uuid.UUID(job_id))
                        if j and j.status not in (RenderJobStatus.SUCCEEDED, RenderJobStatus.CANCELLED):
                            j.status = RenderJobStatus.FAILED
                            j.stage = "failed"
                            j.error_message = str(exc)
                            j.credit_status = CreditStatus.REFUNDED
                            j.completed_at = datetime.now(timezone.utc)
                            await db.commit()
                asyncio.run(_mark_failed())
            except Exception as db_err:
                logger.error(f"[{task_id}] Failed to update failed state in DB: {db_err}")

        # Classify transient vs permanent exceptions
        is_transient = isinstance(exc, (httpx.ConnectError, httpx.TimeoutException, httpx.NetworkError)) or (
            isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code in (502, 503, 504)
        )
        if is_transient and self.request.retries < self.max_retries:
            logger.warning(f"[{task_id}] Retrying render task ({self.request.retries + 1}/{self.max_retries})...")
            raise self.retry(exc=exc)

        raise exc
