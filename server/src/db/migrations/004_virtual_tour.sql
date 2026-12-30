ALTER TABLE properties
  ADD COLUMN tour_url text CHECK (tour_url LIKE 'https://%');