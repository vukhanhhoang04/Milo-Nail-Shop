CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, date TEXT, time TEXT, name TEXT, phone TEXT, services TEXT, amount INTEGER, status TEXT, created INTEGER, UNIQUE(date,time));
