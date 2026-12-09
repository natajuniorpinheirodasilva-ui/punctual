-- Reminders: the owner may let professionals see (and send) everyone's reminders, and each business can write
-- its own message (NULL = the built-in text in the panel's language).

-- +goose Up
ALTER TABLE companies
    ADD COLUMN staff_all_reminders boolean NOT NULL DEFAULT false,
    ADD COLUMN reminder_template text CHECK (length(reminder_template) BETWEEN 1 AND 600);

-- +goose Down
ALTER TABLE companies DROP COLUMN reminder_template, DROP COLUMN staff_all_reminders;
