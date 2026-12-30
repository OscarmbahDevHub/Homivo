ALTER TABLE properties
  ADD COLUMN latitude double precision CHECK (latitude BETWEEN -90 AND 90),
  ADD COLUMN longitude double precision CHECK (longitude BETWEEN -180 AND 180),
  ADD CONSTRAINT location_is_complete
    CHECK ((latitude IS NULL) = (longitude IS NULL));