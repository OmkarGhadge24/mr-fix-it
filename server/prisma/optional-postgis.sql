CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE technician_service_areas
  ADD COLUMN IF NOT EXISTS location geography(Point, 4326);

CREATE OR REPLACE FUNCTION sync_technician_service_area_location()
RETURNS trigger AS $$
BEGIN
  IF NEW.latitude IS NULL OR NEW.longitude IS NULL THEN
    NEW.location := NULL;
  ELSE
    NEW.location := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS technician_service_area_location_sync ON technician_service_areas;
CREATE TRIGGER technician_service_area_location_sync
BEFORE INSERT OR UPDATE OF latitude, longitude
ON technician_service_areas
FOR EACH ROW EXECUTE FUNCTION sync_technician_service_area_location();

UPDATE technician_service_areas
SET location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE INDEX IF NOT EXISTS technician_service_areas_location_gist
  ON technician_service_areas USING GIST (location);
