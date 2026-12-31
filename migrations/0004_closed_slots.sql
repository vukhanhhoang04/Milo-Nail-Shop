CREATE TABLE IF NOT EXISTS closed_slots (
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  PRIMARY KEY (date, time)
);
