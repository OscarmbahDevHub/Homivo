-- More details for each listing
ALTER TABLE properties
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN address text NOT NULL DEFAULT '',
  ADD COLUMN bedrooms integer NOT NULL DEFAULT 0 CHECK (bedrooms >= 0),
  ADD COLUMN bathrooms numeric(3,1) NOT NULL DEFAULT 0 CHECK (bathrooms >= 0),
  ADD COLUMN area_sqft integer CHECK (area_sqft > 0);

-- One property can have many photos
CREATE TABLE property_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url text NOT NULL,
  public_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX property_images_property_idx ON property_images (property_id);

-- Which user saved which property
CREATE TABLE saved_properties (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, property_id)
);