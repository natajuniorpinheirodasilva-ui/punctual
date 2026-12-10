-- Accent-insensitive search: "joao" finds "João", "lamina" finds "Lâminas".
-- search_text() wraps unaccent with a fixed dictionary so it can be IMMUTABLE (usable in indexes later).

-- +goose Up
CREATE EXTENSION IF NOT EXISTS unaccent;

-- +goose StatementBegin
CREATE FUNCTION search_text(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, t) $$;
-- +goose StatementEnd

-- +goose Down
DROP FUNCTION search_text(text);
DROP EXTENSION IF EXISTS unaccent;
