CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('operator', 'analyst', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS districts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS event_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS source_systems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  source_type TEXT NOT NULL,
  base_url TEXT,
  api_key TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS service_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  responsibility TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system_id UUID NOT NULL REFERENCES source_systems(id),
  external_event_id TEXT,
  event_type_id UUID NOT NULL REFERENCES event_types(id),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'processed', 'archived')),
  title TEXT NOT NULL,
  description TEXT,
  occurred_at TIMESTAMP NOT NULL,
  received_at TIMESTAMP NOT NULL DEFAULT NOW(),
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  district_id UUID NOT NULL REFERENCES districts(id),
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (source_system_id, external_event_id)
);

CREATE TABLE IF NOT EXISTS incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES events(id),
  incident_type TEXT NOT NULL CHECK (
    incident_type IN ('traffic_jam', 'utility_failure', 'security_alert', 'other')
  ),
  priority TEXT NOT NULL CHECK (priority IN ('p1', 'p2', 'p3')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (
    status IN ('new', 'in_progress', 'resolved', 'closed')
  ),
  assigned_unit_id UUID REFERENCES service_units(id),
  assigned_user_id UUID REFERENCES users(id),
  opened_at TIMESTAMP NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMP,
  resolution_note TEXT
);

CREATE TABLE IF NOT EXISTS incident_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  changed_by_user_id UUID NOT NULL REFERENCES users(id),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  comment TEXT,
  changed_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS source_ingestion_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system_id UUID NOT NULL REFERENCES source_systems(id),
  request_id TEXT,
  ingestion_status TEXT NOT NULL CHECK (
    ingestion_status IN ('success', 'partial', 'failed')
  ),
  error_message TEXT,
  received_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_occurred_at ON events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_type_occurred_at ON events (event_type_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_district_occurred_at ON events (district_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_severity_status ON events (severity, status);
CREATE INDEX IF NOT EXISTS idx_incidents_status_priority ON incidents (status, priority);
CREATE INDEX IF NOT EXISTS idx_incidents_opened_at ON incidents (opened_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_assigned_unit_status ON incidents (assigned_unit_id, status);
