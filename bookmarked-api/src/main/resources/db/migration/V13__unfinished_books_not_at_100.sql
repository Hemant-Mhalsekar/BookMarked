-- A book taken back from "finished" to "reading" or "want to read" used to keep its 100%.
-- It starts again from the beginning.

UPDATE library_items SET progress_percent = 0, current_page = NULL
WHERE status <> 'COMPLETED' AND progress_percent = 100;
