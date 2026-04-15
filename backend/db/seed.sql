INSERT INTO districts (code, name)
VALUES
  ('center', 'Central District'),
  ('north', 'North District'),
  ('south', 'South District')
ON CONFLICT (code) DO NOTHING;

INSERT INTO event_types (code, name)
VALUES
  ('traffic', 'Traffic'),
  ('utility', 'Utility'),
  ('security', 'Security')
ON CONFLICT (code) DO NOTHING;

INSERT INTO service_units (code, name, responsibility)
VALUES
  ('transport_dispatch', 'Transport Dispatch Center', 'Traffic and public transport response'),
  ('utility_response', 'Utility Response Team', 'Water, energy and коммунальные аварии'),
  ('security_center', 'Security Monitoring Center', 'Public safety and emergency response')
ON CONFLICT (code) DO NOTHING;

INSERT INTO users (email, password_hash, full_name, role)
VALUES
  (
    'operator@citypulse.local',
    '$2b$10$EuvHW9TIyPwcBH3NfTCE4.U1/zbpVKQlshdBSWXEiJ87L7..XPtNa',
    'City Operator',
    'operator'
  ),
  (
    'analyst@citypulse.local',
    '$2b$10$5NuV6DHGvn/lBjxSWSAe3.Ag/4zk/HDzIBr4ppOHU3nLa5m9ofQb.',
    'City Analyst',
    'analyst'
  ),
  (
    'admin@citypulse.local',
    '$2b$10$cTd9VPlmDnrDPW4sd/Dw0OStF4fYMk.uXz9Cdh6WwcHcutKednhKm',
    'Platform Admin',
    'admin'
  )
ON CONFLICT (email) DO NOTHING;

INSERT INTO source_systems (code, name, source_type, base_url, api_key)
VALUES
  ('traffic-feed', 'Traffic Feed', 'traffic', 'https://traffic.example.local', 'traffic-secret-key'),
  ('utility-feed', 'Utility Feed', 'utility', 'https://utility.example.local', 'utility-secret-key'),
  ('security-feed', 'Security Feed', 'security', 'https://security.example.local', 'security-secret-key')
ON CONFLICT (code) DO NOTHING;

INSERT INTO events (
  source_system_id,
  external_event_id,
  event_type_id,
  severity,
  title,
  description,
  occurred_at,
  latitude,
  longitude,
  district_id,
  raw_payload
)
SELECT
  ss.id,
  seed.external_event_id,
  et.id,
  seed.severity,
  seed.title,
  seed.description,
  seed.occurred_at::timestamp,
  seed.latitude::numeric,
  seed.longitude::numeric,
  d.id,
  seed.raw_payload::jsonb
FROM (
  VALUES
    (
      'traffic-feed',
      'traffic-1001',
      'traffic',
      'high',
      'Bus route delayed on Main Avenue',
      'Route 47 is delayed by 12 minutes due to congestion.',
      NOW() - INTERVAL '45 minutes',
      55.751000,
      37.617000,
      'center',
      '{"vehiclesDelayed":3}'
    ),
    (
      'utility-feed',
      'utility-2001',
      'utility',
      'critical',
      'Water supply outage in North District',
      'Emergency repair required after pipeline damage.',
      NOW() - INTERVAL '2 hours',
      55.790000,
      37.610000,
      'north',
      '{"affectedBuildings":8}'
    ),
    (
      'security-feed',
      'security-3001',
      'security',
      'medium',
      'Crowd alert near central station',
      'High pedestrian density detected by monitoring system.',
      NOW() - INTERVAL '30 minutes',
      55.755000,
      37.620000,
      'center',
      '{"cameraId":"CAM-17"}'
    ),
    (
      'traffic-feed',
      'traffic-1002',
      'traffic',
      'low',
      'Traffic slowdown on Riverside Road',
      'Traffic speed reduced but movement continues.',
      NOW() - INTERVAL '20 minutes',
      55.735000,
      37.590000,
      'south',
      '{"averageSpeed":24}'
    ),
    (
      'security-feed',
      'security-3002',
      'security',
      'high',
      'Unauthorized access alert at depot',
      'Security perimeter breach detected.',
      NOW() - INTERVAL '10 minutes',
      55.782000,
      37.602000,
      'north',
      '{"zone":"Depot-2"}'
    )
) AS seed(
  source_code,
  external_event_id,
  event_type_code,
  severity,
  title,
  description,
  occurred_at,
  latitude,
  longitude,
  district_code,
  raw_payload
)
JOIN source_systems ss ON ss.code = seed.source_code
JOIN event_types et ON et.code = seed.event_type_code
JOIN districts d ON d.code = seed.district_code
ON CONFLICT (source_system_id, external_event_id) DO NOTHING;

INSERT INTO incidents (
  event_id,
  incident_type,
  priority,
  status,
  assigned_unit_id,
  assigned_user_id,
  opened_at,
  resolved_at,
  resolution_note
)
SELECT
  e.id,
  seed.incident_type,
  seed.priority,
  seed.status,
  su.id,
  u.id,
  seed.opened_at::timestamp,
  seed.resolved_at::timestamp,
  seed.resolution_note
FROM (
  VALUES
    (
      'traffic-1001',
      'traffic_jam',
      'p2',
      'in_progress',
      'transport_dispatch',
      'operator@citypulse.local',
      NOW() - INTERVAL '45 minutes',
      NULL,
      'Traffic team is monitoring route 47.'
    ),
    (
      'utility-2001',
      'utility_failure',
      'p1',
      'resolved',
      'utility_response',
      'operator@citypulse.local',
      NOW() - INTERVAL '2 hours',
      NOW() - INTERVAL '35 minutes',
      'Pipe section isolated and water restored.'
    ),
    (
      'security-3002',
      'security_alert',
      'p2',
      'new',
      'security_center',
      NULL,
      NOW() - INTERVAL '10 minutes',
      NULL,
      NULL
    )
) AS seed(
  external_event_id,
  incident_type,
  priority,
  status,
  service_unit_code,
  user_email,
  opened_at,
  resolved_at,
  resolution_note
)
JOIN events e ON e.external_event_id = seed.external_event_id
JOIN service_units su ON su.code = seed.service_unit_code
LEFT JOIN users u ON u.email = seed.user_email
WHERE NOT EXISTS (
  SELECT 1
  FROM incidents i
  WHERE i.event_id = e.id
);

INSERT INTO incident_history (
  incident_id,
  changed_by_user_id,
  from_status,
  to_status,
  comment,
  changed_at
)
SELECT
  i.id,
  u.id,
  seed.from_status,
  seed.to_status,
  seed.comment,
  seed.changed_at::timestamp
FROM (
  VALUES
    (
      'traffic-1001',
      'operator@citypulse.local',
      'new',
      'in_progress',
      'Transport dispatch took the incident into work.',
      NOW() - INTERVAL '40 minutes'
    ),
    (
      'utility-2001',
      'operator@citypulse.local',
      'new',
      'in_progress',
      'Utility response team dispatched.',
      NOW() - INTERVAL '100 minutes'
    ),
    (
      'utility-2001',
      'operator@citypulse.local',
      'in_progress',
      'resolved',
      'Repair completed, monitoring post-recovery.',
      NOW() - INTERVAL '35 minutes'
    )
) AS seed(
  external_event_id,
  user_email,
  from_status,
  to_status,
  comment,
  changed_at
)
JOIN events e ON e.external_event_id = seed.external_event_id
JOIN incidents i ON i.event_id = e.id
JOIN users u ON u.email = seed.user_email
WHERE NOT EXISTS (
  SELECT 1
  FROM incident_history ih
  WHERE ih.incident_id = i.id
    AND ih.comment = seed.comment
);
