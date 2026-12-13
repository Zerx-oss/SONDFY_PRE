CREATE TABLE IF NOT EXISTS app_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data TEXT NOT NULL
);
INSERT OR IGNORE INTO app_state (id, data) VALUES (1, '{"users":[],"playlists":[],"favorites":[],"tracks":[],"friendRequests":[],"friendships":[],"messages":[],"posts":[]}');
