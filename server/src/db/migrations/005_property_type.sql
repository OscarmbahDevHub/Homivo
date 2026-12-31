ALTER TABLE properties
  ADD COLUMN property_type text NOT NULL DEFAULT 'house'
  CHECK (property_type IN ('apartment', 'penthouse', 'house'));
