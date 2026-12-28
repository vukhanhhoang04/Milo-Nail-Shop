CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  sort_order INTEGER DEFAULT 0
);

INSERT INTO services (name, price, sort_order) VALUES
  ('Tay', 70, 1),
  ('Chân', 60, 2),
  ('Úp móng', 20, 3),
  ('Phá gel – Sơn thường', 5, 4),
  ('Phá gel – Móng úp', 10, 5),
  ('Design', 30, 6);

CREATE TABLE IF NOT EXISTS closed_days (
  date TEXT PRIMARY KEY,
  reason TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS feedbacks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  src TEXT NOT NULL,
  created INTEGER NOT NULL
);

INSERT INTO feedbacks (src, created) VALUES
  ('/fb1.jpg', 1),
  ('/fb2.jpg', 2),
  ('/fb3.jpg', 3),
  ('/fb4.jpg', 4),
  ('/fb5.jpg', 5),
  ('/fb6.jpg', 6),
  ('/fb7.jpg', 7);
