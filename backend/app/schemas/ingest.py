from typing import Literal

from pydantic import BaseModel, Field


class IngestSourceOutcome(BaseModel):
    source_id: int
    name: str
    status: Literal["success", "failed", "skipped"]
    articles_created: int = 0
    error: str | None = None


class IngestResponse(BaseModel):
    sources_processed: int
    articles_fetched: int
    articles_created: int
    articles_skipped_duplicate: int
    titles_revised: int = 0
    clusters_created: int
    clusters_updated: int
    errors: list[str] = Field(default_factory=list)
    source_outcomes: list[IngestSourceOutcome] = Field(default_factory=list)


class IngestAcceptedResponse(BaseModel):
    job_id: str
    status: str = "queued"


class IngestJobStatusResponse(BaseModel):
    job_id: str
    status: str
    result: IngestResponse | None = None
    error: str | None = None
    progress_current: int | None = None
    progress_total: int | None = None
    source_outcomes: list[IngestSourceOutcome] = Field(default_factory=list)
