-- Esquema inicial de Readit. Las fechas son milisegundos desde epoch (Date.now()).

CREATE TABLE books (
    id              TEXT PRIMARY KEY,
    hash            TEXT NOT NULL UNIQUE,
    title           TEXT NOT NULL,
    author          TEXT NOT NULL DEFAULT '',
    language        TEXT,
    publisher       TEXT,
    description     TEXT,
    format          TEXT NOT NULL,
    file_path       TEXT NOT NULL,
    cover_path      TEXT,
    added_at        INTEGER NOT NULL,
    last_opened_at  INTEGER,
    progress        REAL NOT NULL DEFAULT 0,
    location_cfi    TEXT,
    status          TEXT NOT NULL DEFAULT 'none', -- none | want | reading | finished
    finished_at     INTEGER
);

CREATE TABLE annotations (
    id          TEXT PRIMARY KEY,
    book_id     TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL,              -- highlight | bookmark
    cfi         TEXT NOT NULL,
    color       TEXT,
    style       TEXT,                       -- highlight | underline
    text        TEXT,
    note        TEXT,
    chapter     TEXT,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_annotations_book ON annotations(book_id);

CREATE TABLE collections (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL
);

CREATE TABLE collection_books (
    collection_id   TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    book_id         TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    added_at        INTEGER NOT NULL,
    PRIMARY KEY (collection_id, book_id)
);

-- book_id pasa a NULL al borrar el libro para no perder el historial de estadísticas
CREATE TABLE reading_sessions (
    id              TEXT PRIMARY KEY,
    book_id         TEXT REFERENCES books(id) ON DELETE SET NULL,
    started_at      INTEGER NOT NULL,
    ended_at        INTEGER NOT NULL,
    seconds         INTEGER NOT NULL DEFAULT 0,
    start_fraction  REAL,
    end_fraction    REAL
);
CREATE INDEX idx_sessions_started ON reading_sessions(started_at);
CREATE INDEX idx_sessions_book ON reading_sessions(book_id);

CREATE TABLE settings (
    key     TEXT PRIMARY KEY,
    value   TEXT NOT NULL
);
