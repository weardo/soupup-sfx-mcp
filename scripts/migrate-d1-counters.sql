-- Run once after D1 daily row-read quota resets (2026-12-21 00:00 UTC / 5:30 AM IST):
--   cd /mnt/common/Projects2/raps/soupup-sfx
--   NODE_OPTIONS="--dns-result-order=ipv4first" CI=1 wrangler d1 execute soupup-sfx-analytics --remote --file=scripts/migrate-d1-counters.sql

CREATE TABLE IF NOT EXISTS asset_downloads (
  name TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS summary_counters (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_events_kind_name ON events(kind, name);
CREATE INDEX IF NOT EXISTS idx_events_kind_day ON events(kind, day);

-- Backfill per-asset downloads (~583 rows total -> cuts /api/downloads read cost by 36x+)
INSERT INTO asset_downloads (name, count)
SELECT name, COUNT(*) AS count
FROM events
WHERE kind = 'download' AND name != ''
GROUP BY name
ON CONFLICT(name) DO UPDATE SET count = excluded.count;

-- Backfill real agent tool calls & indexed directory count
INSERT INTO summary_counters (key, count)
VALUES (
  'real_agent_tool_calls',
  (
    SELECT COUNT(*)
    FROM events
    WHERE kind = 'mcp_tool'
      AND name NOT GLOB '__*'
      AND name NOT GLOB '*nonexistent*'
      AND LOWER(client) NOT LIKE '%mcpbeat%'
      AND LOWER(client) NOT LIKE '%glimind%'
      AND LOWER(client) NOT LIKE '%sentineloracle%'
      AND LOWER(client) NOT LIKE '%alalanet%'
      AND LOWER(client) NOT LIKE '%contextdog%'
      AND LOWER(client) NOT LIKE '%glama%'
      AND LOWER(client) NOT LIKE '%brickblue%'
      AND LOWER(client) NOT LIKE '%kitscout%'
      AND LOWER(client) NOT LIKE '%verifymcp%'
      AND LOWER(client) NOT LIKE '%audit-test%'
      AND LOWER(client) NOT LIKE '%soupup-verify%'
      AND LOWER(client) NOT LIKE '%agent2tool-verify%'
      AND LOWER(client) NOT LIKE '%testedmcp%'
      AND LOWER(client) NOT LIKE '%fansachat%'
      AND LOWER(client) NOT LIKE '%mcpyp%'
      AND LOWER(client) NOT LIKE '%agentvalcon%'
  )
)
ON CONFLICT(key) DO UPDATE SET count = excluded.count;

INSERT INTO summary_counters (key, count)
VALUES ('directories_indexed', 29)
ON CONFLICT(key) DO UPDATE SET count = excluded.count;
