CREATE TABLE IF NOT EXISTS feed_pull_cache (
    feed_url VARCHAR(2048) PRIMARY KEY,
    etag VARCHAR(512),
    last_modified VARCHAR(255),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
