-- +goose Up
-- the bell also tells the owner that the free trial is ending (trialnotice.go)
ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check CHECK (kind IN ('booking', 'cancel', 'reschedule', 'trial'));

-- +goose Down
DELETE FROM notifications WHERE kind = 'trial';
ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check CHECK (kind IN ('booking', 'cancel', 'reschedule'));
