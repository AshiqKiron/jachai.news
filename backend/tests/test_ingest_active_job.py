from types import SimpleNamespace

from app.schemas.ingest import IngestJobStatusResponse, IngestResponse
from app.services.ingest_live import (
    begin_inline_ingest,
    finish_inline_ingest,
    inline_ingest_status,
    note_inline_ingest_progress,
    publish_inline_ingest_success,
)
from app.services.ingest_active_job import (
    ACTIVE_INGEST_JOB_KEY,
    clear_active_ingest_job,
    read_active_ingest_job_id,
    remember_active_ingest_job,
)
from app.services.ingest_queue import _ingest_job_id_from_snapshot, get_active_ingest_job_status


class _MemoryRedis:
    def __init__(self) -> None:
        self.store: dict[str, str] = {}

    def get(self, key: str) -> str | None:
        return self.store.get(key)

    def set(self, key: str, value: str, ex: int | None = None) -> None:
        self.store[key] = value

    def delete(self, key: str) -> None:
        self.store.pop(key, None)


def _use_memory(monkeypatch) -> _MemoryRedis:
    fake = _MemoryRedis()
    monkeypatch.setattr("app.services.ingest_active_job._sync_redis", lambda: fake)
    return fake


def test_remember_and_read_active_job(monkeypatch) -> None:
    fake = _use_memory(monkeypatch)
    remember_active_ingest_job("job-a")
    assert fake.store[ACTIVE_INGEST_JOB_KEY] == "job-a"
    assert read_active_ingest_job_id() == "job-a"


def test_clear_does_not_drop_a_newer_job(monkeypatch) -> None:
    _use_memory(monkeypatch)
    remember_active_ingest_job("job-a")
    remember_active_ingest_job("job-b")
    clear_active_ingest_job("job-a")
    assert read_active_ingest_job_id() == "job-b"
    clear_active_ingest_job("job-b")
    assert read_active_ingest_job_id() is None


def test_active_status_returns_a_running_job(monkeypatch) -> None:
    _use_memory(monkeypatch)
    remember_active_ingest_job("job-a")

    def _status(job_id: str) -> IngestJobStatusResponse:
        return IngestJobStatusResponse(job_id=job_id, status="PROGRESS", progress_current=2, progress_total=10)

    monkeypatch.setattr("app.services.ingest_queue.get_ingest_job_status", _status)
    status = get_active_ingest_job_status()
    assert status is not None
    assert status.job_id == "job-a"
    assert status.progress_current == 2
    assert read_active_ingest_job_id() == "job-a"


def test_active_status_drops_a_finished_job(monkeypatch) -> None:
    _use_memory(monkeypatch)
    remember_active_ingest_job("job-a")

    def _status(job_id: str) -> IngestJobStatusResponse:
        return IngestJobStatusResponse(job_id=job_id, status="SUCCESS")

    monkeypatch.setattr("app.services.ingest_queue.get_ingest_job_status", _status)
    assert get_active_ingest_job_status() is None
    assert read_active_ingest_job_id() is None


def test_no_redis_means_no_active_job(monkeypatch) -> None:
    monkeypatch.setattr("app.services.ingest_active_job._sync_redis", lambda: None)
    monkeypatch.setattr("app.services.ingest_queue.discover_running_ingest_job_id", lambda: None)
    assert read_active_ingest_job_id() is None
    remember_active_ingest_job("job-a")
    assert get_active_ingest_job_status() is None


def test_inline_ingest_stays_visible_until_it_finishes() -> None:
    finish_inline_ingest()
    assert inline_ingest_status() is None
    begin_inline_ingest()
    started = inline_ingest_status()
    assert started is not None
    assert started.job_id == "inline"
    assert started.status == "PROGRESS"
    note_inline_ingest_progress(
        SimpleNamespace(
            source_outcomes=[
                SimpleNamespace(
                    source_id=3,
                    name="Prothom Alo",
                    status="success",
                    articles_created=2,
                    error=None,
                )
            ]
        ),
        1,
        4,
    )
    running = inline_ingest_status()
    assert running is not None
    assert running.progress_current == 1
    assert running.progress_total == 4
    assert running.source_outcomes[0].name == "Prothom Alo"
    publish_inline_ingest_success(
        IngestResponse(
            sources_processed=1,
            articles_fetched=2,
            articles_created=2,
            articles_skipped_duplicate=0,
            clusters_created=1,
            clusters_updated=0,
        )
    )
    assert inline_ingest_status() is not None
    assert inline_ingest_status().status == "PROGRESS"
    finish_inline_ingest()
    finished = inline_ingest_status()
    assert finished is not None
    assert finished.status == "SUCCESS"
    assert finished.result is not None
    assert finished.result.articles_created == 2
    assert inline_ingest_status() is None


def test_worker_snapshot_picks_the_ingest_task() -> None:
    assert _ingest_job_id_from_snapshot(None) is None
    assert (
        _ingest_job_id_from_snapshot(
            {
                "worker1": [
                    {"name": "app.workers.other", "id": "nope"},
                    {"name": "app.workers.ingest_tasks.run_rss_ingest_task", "id": "job-live"},
                ]
            }
        )
        == "job-live"
    )


def test_active_status_uses_a_worker_when_redis_is_empty(monkeypatch) -> None:
    _use_memory(monkeypatch)
    monkeypatch.setattr("app.services.ingest_queue.discover_running_ingest_job_id", lambda: "job-live")

    def _status(job_id: str) -> IngestJobStatusResponse:
        return IngestJobStatusResponse(job_id=job_id, status="PROGRESS", progress_current=1, progress_total=4)

    monkeypatch.setattr("app.services.ingest_queue.get_ingest_job_status", _status)
    status = get_active_ingest_job_status()
    assert status is not None
    assert status.job_id == "job-live"
    assert status.progress_current == 1
