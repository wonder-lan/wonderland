-- Keep the v2 anonymous article_likes table separate. Never assign anonymous votes to accounts.
CREATE TABLE IF NOT EXISTS votes (
  article TEXT NOT NULL, uid TEXT NOT NULL, PRIMARY KEY(article,uid)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY, article TEXT NOT NULL, thread TEXT NOT NULL,
  block TEXT NOT NULL, offset16 INTEGER NOT NULL, end16 INTEGER NOT NULL, quote TEXT NOT NULL,
  uid TEXT NOT NULL, login TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_article ON comments(article,created);
CREATE INDEX IF NOT EXISTS comments_thread ON comments(article,thread);
CREATE TABLE IF NOT EXISTS views (
  event TEXT PRIMARY KEY, page TEXT NOT NULL, day TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS views_page ON views(page);
CREATE INDEX IF NOT EXISTS views_day ON views(day,page);
CREATE TABLE IF NOT EXISTS oauth (
  state TEXT PRIMARY KEY, browser TEXT NOT NULL, challenge TEXT NOT NULL,
  verifier TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
  digest TEXT PRIMARY KEY, challenge TEXT NOT NULL, uid TEXT NOT NULL,
  login TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY, uid TEXT NOT NULL, login TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
