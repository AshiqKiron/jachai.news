from typing import Literal, cast

from app.schemas.ingest import IngestResponse, IngestSourceOutcome
from app.services.rss_ingestion import IngestResult


def ingest_response_from_result(result: IngestResult) -> IngestResponse:
    outcomes: list[IngestSourceOutcome] = []
    for row in result.source_outcomes:
        outcomes.append(
            IngestSourceOutcome(
                source_id=row.source_id,
                name=row.name,
                status=cast(Literal["success", "failed", "skipped"], row.status),
                articles_created=row.articles_created,
                error=row.error,
            )
        )
    return IngestResponse(
        sources_processed=result.sources_processed,
        articles_fetched=result.articles_fetched,
        articles_created=result.articles_created,
        articles_skipped_duplicate=result.articles_skipped_duplicate,
        titles_revised=result.titles_revised,
        clusters_created=result.clusters_created,
        clusters_updated=result.clusters_updated,
        errors=result.errors,
        source_outcomes=outcomes,
    )