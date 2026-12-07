-- Public feeds sort and slice articles. These indexes keep that work on the
-- index when the table grows into the tens or hundreds of thousands of rows.

CREATE INDEX IF NOT EXISTS articles_published_at_id_idx
    ON articles (published_at DESC NULLS LAST, id DESC);

CREATE INDEX IF NOT EXISTS articles_source_published_idx
    ON articles (source_id, published_at DESC NULLS LAST, id DESC);

CREATE INDEX IF NOT EXISTS articles_rumor_published_idx
    ON articles (published_at DESC NULLS LAST, id DESC)
    WHERE is_rumor IS TRUE;

CREATE INDEX IF NOT EXISTS articles_cluster_published_idx
    ON articles (cluster_id, published_at DESC NULLS LAST, id DESC)
    WHERE cluster_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS clusters_created_at_id_idx
    ON clusters (created_at DESC, id DESC);

DROP INDEX IF EXISTS clusters_created_at_idx;
