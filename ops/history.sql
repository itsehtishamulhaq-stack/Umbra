BEGIN;
CREATE TEMP TABLE sample AS SELECT 'c'||(i/100) AS campaign,(i%100)+1 AS version,md5(i::text) AS payload FROM generate_series(0,99999) i;
ANALYZE sample;
EXPLAIN (ANALYZE,BUFFERS) SELECT * FROM sample WHERE campaign='c300' AND version<=45 ORDER BY version;
CREATE UNIQUE INDEX sample_version ON sample(campaign,version);
ANALYZE sample;
EXPLAIN (ANALYZE,BUFFERS) SELECT * FROM sample WHERE campaign='c300' AND version<=45 ORDER BY version;
ROLLBACK;
