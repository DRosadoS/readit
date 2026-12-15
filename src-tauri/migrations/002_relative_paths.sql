-- Book and cover paths are stored relative to the app data directory ("library/<hash>.<ext>",
-- "covers/<id>.jpg"): the directory differs between computers, so absolute paths broke copies and backups.
--
-- Existing rows hold the absolute path of this computer. The file name is the last segment, after
-- the final "\" or "/": rtrim() strips every trailing character that is not a "\", which leaves the
-- folder part, and replace() removes it.
UPDATE books
SET file_path = 'library/' || replace(
        replace(file_path, '/', '\'),
        rtrim(replace(file_path, '/', '\'), replace(replace(file_path, '/', '\'), '\', '')),
        ''
    )
WHERE file_path NOT LIKE 'library/%';

UPDATE books
SET cover_path = 'covers/' || replace(
        replace(cover_path, '/', '\'),
        rtrim(replace(cover_path, '/', '\'), replace(replace(cover_path, '/', '\'), '\', '')),
        ''
    )
WHERE cover_path IS NOT NULL AND cover_path NOT LIKE 'covers/%';
