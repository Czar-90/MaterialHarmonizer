"""
MatriX — FastAPI Matching Service
==================================
Persistent service that pre-loads BGE + SpaCy models at startup.
Jobs are processed in background threads with progress tracking.

Endpoints:
  POST /jobs           — Submit a matching job (returns immediately with job_id)
  GET  /jobs/{job_id}  — Poll job status + progress
  GET  /jobs           — List all jobs
  DELETE /jobs/{job_id} — Cancel / delete a job
  GET  /health         — Health check (model status)

Usage:
  uvicorn service:app --host 0.0.0.0 --port 8100 --workers 1

  workers=1 is intentional: GPU models cannot be shared across forked processes.
  Concurrency comes from background threads (one job at a time to avoid GPU OOM).
"""

import json
import logging
import os
import sys
import threading
import time
import traceback
import uuid
from collections import OrderedDict
from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Ensure the python dir is on the path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from matching_engine_v4 import MaterialMatcherV4, EngineConfig

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    stream=sys.stderr,
)
logger = logging.getLogger("matrix-service")


# ─────────────────────────────────────────────────────────────────────────────
# MODELS
# ─────────────────────────────────────────────────────────────────────────────

class JobStatus(str, Enum):
    QUEUED     = "queued"
    PROCESSING = "processing"
    COMPLETE   = "complete"
    FAILED     = "failed"


class JobRequest(BaseModel):
    materials: List[dict]
    config: Optional[dict] = None  # Optional config overrides


class JobProgress(BaseModel):
    job_id: str
    status: JobStatus
    progress: int = 0        # 0-100
    stage: str = ""
    detail: str = ""
    created_at: str = ""
    completed_at: Optional[str] = None
    total_rows: int = 0
    result: Optional[dict] = None
    error: Optional[str] = None


# ─────────────────────────────────────────────────────────────────────────────
# JOB STORE (in-memory, single-process)
# ─────────────────────────────────────────────────────────────────────────────

class JobStore:
    """Thread-safe job storage. Good enough for single-server deployment."""

    def __init__(self, max_jobs: int = 100):
        self._lock = threading.Lock()
        self._jobs: OrderedDict[str, dict] = OrderedDict()
        self._max_jobs = max_jobs

    def create(self, job_id: str, total_rows: int) -> dict:
        with self._lock:
            # Evict old jobs if at capacity
            while len(self._jobs) >= self._max_jobs:
                self._jobs.popitem(last=False)
            job = {
                "job_id": job_id,
                "status": JobStatus.QUEUED,
                "progress": 0,
                "stage": "queued",
                "detail": f"Queued with {total_rows} materials",
                "created_at": datetime.utcnow().isoformat() + "Z",
                "completed_at": None,
                "total_rows": total_rows,
                "result": None,
                "error": None,
            }
            self._jobs[job_id] = job
            return job

    def get(self, job_id: str) -> Optional[dict]:
        with self._lock:
            return self._jobs.get(job_id)

    def update(self, job_id: str, **kwargs):
        with self._lock:
            if job_id in self._jobs:
                self._jobs[job_id].update(kwargs)

    def list_all(self) -> List[dict]:
        with self._lock:
            # Return without full result payloads (for listing)
            return [
                {k: v for k, v in job.items() if k != "result"}
                for job in reversed(self._jobs.values())
            ]

    def delete(self, job_id: str) -> bool:
        with self._lock:
            if job_id in self._jobs:
                del self._jobs[job_id]
                return True
            return False


# ─────────────────────────────────────────────────────────────────────────────
# WORKER (background thread, one job at a time)
# ─────────────────────────────────────────────────────────────────────────────

class MatchingWorker:
    """
    Processes jobs sequentially in a background thread.
    Shares pre-loaded encoder and nlp models across all jobs.
    """

    def __init__(self, store: JobStore):
        self.store = store
        self._encoder = None
        self._nlp = None
        self._device = "cpu"
        self._models_ready = threading.Event()
        self._job_semaphore = threading.Semaphore(1)  # Only 1 concurrent job (GPU memory)

    def preload_models(self):
        """Pre-load BGE and SpaCy models. Called at startup."""
        logger.info("[Worker] Pre-loading models...")
        t0 = time.perf_counter()

        dummy = MaterialMatcherV4()
        self._encoder = dummy._get_encoder()
        self._nlp = dummy._get_nlp()
        self._device = dummy._device

        elapsed = time.perf_counter() - t0
        logger.info(f"[Worker] Models loaded in {elapsed:.1f}s on {self._device}")
        self._models_ready.set()

    def submit(self, job_id: str, materials: List[dict], config: Optional[dict] = None):
        """Submit a job for background processing."""
        thread = threading.Thread(
            target=self._run_job,
            args=(job_id, materials, config),
            daemon=True,
        )
        thread.start()

    def _run_job(self, job_id: str, materials: List[dict], config_overrides: Optional[dict]):
        """Execute matching in background thread."""
        # Wait for models to be ready (should already be, but just in case)
        self._models_ready.wait(timeout=120)

        # Acquire semaphore (serialize GPU jobs)
        acquired = self._job_semaphore.acquire(timeout=300)
        if not acquired:
            self.store.update(
                job_id,
                status=JobStatus.FAILED,
                error="Timed out waiting for GPU — another job is still running",
            )
            return

        try:
            self.store.update(job_id, status=JobStatus.PROCESSING)

            # Build config
            cfg = EngineConfig()
            if config_overrides:
                for k, v in config_overrides.items():
                    if hasattr(cfg, k):
                        setattr(cfg, k, v)

            # Progress callback
            def progress_cb(stage: str, pct: int, detail: str = ""):
                self.store.update(
                    job_id,
                    progress=pct,
                    stage=stage,
                    detail=detail,
                )

            # Create matcher with shared models
            matcher = MaterialMatcherV4(
                config=cfg,
                encoder=self._encoder,
                nlp=self._nlp,
                progress_cb=progress_cb,
            )

            # Run matching
            result_dict = matcher.match_materials(materials)
            clusters = result_dict.get('clusters', [])
            singletons = result_dict.get('singletons', [])
            summary = matcher.get_summary()

            self.store.update(
                job_id,
                status=JobStatus.COMPLETE,
                progress=100,
                stage="complete",
                detail=f"{len(clusters)} clusters in {summary.get('total_time_seconds', 0)}s",
                completed_at=datetime.utcnow().isoformat() + "Z",
                result={
                    "clusters": clusters,
                    "singletons": singletons,
                    "summary": summary,
                    "matchCount": len(clusters),
                    "stats": {
                        "candidatesGenerated": summary.get('total_candidates', 0),
                        "savedCandidates": len(clusters),
                        "routingBreakdown": {
                            "auto_merge": sum(1 for c in clusters if c.get("status") == "auto_merged"),
                            "human_review": sum(1 for c in clusters if c.get("status") == "human_review"),
                            "unmatched": len(singletons),
                        },
                    },
                },
            )

            logger.info(
                f"[Worker] Job {job_id[:8]} complete: "
                f"{len(clusters)} clusters, {summary.get('total_time_seconds', 0):.1f}s, "
                f"{summary.get('rows_per_second', 0):.0f} rows/sec"
            )

        except Exception as exc:
            logger.error(f"[Worker] Job {job_id[:8]} failed: {exc}")
            logger.error(traceback.format_exc())
            self.store.update(
                job_id,
                status=JobStatus.FAILED,
                error=str(exc),
                completed_at=datetime.utcnow().isoformat() + "Z",
            )
        finally:
            self._job_semaphore.release()


# ─────────────────────────────────────────────────────────────────────────────
# APP
# ─────────────────────────────────────────────────────────────────────────────

store = JobStore()
worker = MatchingWorker(store)

app = FastAPI(
    title="MatriX Matching Service",
    description="AI-driven material code harmonization engine",
    version="4.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    """Pre-load models in a background thread so uvicorn starts fast."""
    thread = threading.Thread(target=worker.preload_models, daemon=True)
    thread.start()


# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    """Health check — reports model readiness."""
    return {
        "status": "ok",
        "models_ready": worker._models_ready.is_set(),
        "device": worker._device,
    }


@app.post("/jobs")
def create_job(req: JobRequest):
    """Submit a matching job. Returns immediately with job_id."""
    if not req.materials:
        raise HTTPException(status_code=400, detail="No materials provided")

    job_id = str(uuid.uuid4())
    store.create(job_id, total_rows=len(req.materials))

    logger.info(f"[API] Job {job_id[:8]} created: {len(req.materials)} materials")
    worker.submit(job_id, req.materials, req.config)

    return {
        "success": True,
        "job_id": job_id,
        "total_rows": len(req.materials),
    }


@app.get("/jobs/{job_id}")
def get_job(job_id: str):
    """Poll job status. Returns progress, results (when complete), or error."""
    job = store.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.get("/jobs")
def list_jobs():
    """List all jobs (without full result payloads)."""
    return {"jobs": store.list_all()}


@app.delete("/jobs/{job_id}")
def delete_job(job_id: str):
    """Delete a job from the store."""
    if store.delete(job_id):
        return {"success": True}
    raise HTTPException(status_code=404, detail="Job not found")


# ─────────────────────────────────────────────────────────────────────────────
# ENTRY POINT
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("MATRIX_SERVICE_PORT", 8100))
    logger.info(f"Starting MatriX service on port {port}...")
    uvicorn.run(app, host="0.0.0.0", port=port, workers=1, log_level="info")
