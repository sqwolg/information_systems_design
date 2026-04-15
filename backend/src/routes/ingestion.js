import express from "express";
import { optionalAuth } from "../middleware/auth.js";
import { withTransaction } from "../db.js";

const router = express.Router();

function mapIncidentType(eventTypeCode) {
  if (eventTypeCode === "traffic") return "traffic_jam";
  if (eventTypeCode === "utility") return "utility_failure";
  if (eventTypeCode === "security") return "security_alert";
  return "other";
}

function mapPriority(severity) {
  if (severity === "critical") return "p1";
  if (severity === "high") return "p2";
  return "p3";
}

router.post("/events/ingest", optionalAuth, async (req, res) => {
  const {
    sourceSystemCode,
    externalEventId,
    eventTypeCode,
    severity = "medium",
    title,
    description,
    occurredAt,
    latitude,
    longitude,
    districtCode,
  } = req.body;

  if (!sourceSystemCode || !eventTypeCode || !title || !districtCode) {
    return res.status(400).json({
      message:
        "sourceSystemCode, eventTypeCode, title and districtCode are required.",
    });
  }

  const apiKey = req.headers["x-source-api-key"];

  try {
    const payload = await withTransaction(async (client) => {
      const sourceSystemResult = await client.query(
        `
          SELECT id, api_key
          FROM source_systems
          WHERE code = $1 AND is_active = true
        `,
        [sourceSystemCode]
      );

      const sourceSystem = sourceSystemResult.rows[0];

      if (!sourceSystem) {
        throw new Error("Unknown source system.");
      }

      const hasAdminJwt = req.user?.role === "admin";
      const hasValidApiKey = apiKey && apiKey === sourceSystem.api_key;

      if (!hasAdminJwt && !hasValidApiKey) {
        throw new Error("Invalid source credentials.");
      }

      const eventTypeResult = await client.query(
        `
          SELECT id, code
          FROM event_types
          WHERE code = $1
        `,
        [eventTypeCode]
      );

      const districtResult = await client.query(
        `
          SELECT id
          FROM districts
          WHERE code = $1
        `,
        [districtCode]
      );

      const eventType = eventTypeResult.rows[0];
      const district = districtResult.rows[0];

      if (!eventType || !district) {
        throw new Error("Dictionary values not found.");
      }

      let eventId;

      if (externalEventId) {
        const existingResult = await client.query(
          `
            SELECT id
            FROM events
            WHERE source_system_id = $1 AND external_event_id = $2
          `,
          [sourceSystem.id, externalEventId]
        );

        if (existingResult.rows[0]) {
          eventId = existingResult.rows[0].id;

          await client.query(
            `
              UPDATE events
              SET
                event_type_id = $2,
                severity = $3,
                title = $4,
                description = $5,
                occurred_at = $6,
                latitude = $7,
                longitude = $8,
                district_id = $9,
                raw_payload = $10
              WHERE id = $1
            `,
            [
              eventId,
              eventType.id,
              severity,
              title,
              description || null,
              occurredAt || new Date(),
              latitude || null,
              longitude || null,
              district.id,
              req.body,
            ]
          );
        }
      }

      if (!eventId) {
        const eventResult = await client.query(
          `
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
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING id
          `,
          [
            sourceSystem.id,
            externalEventId || null,
            eventType.id,
            severity,
            title,
            description || null,
            occurredAt || new Date(),
            latitude || null,
            longitude || null,
            district.id,
            req.body,
          ]
        );

        eventId = eventResult.rows[0].id;
      }

      let incident = null;

      if (["high", "critical"].includes(severity)) {
        const incidentResult = await client.query(
          `
            SELECT id
            FROM incidents
            WHERE event_id = $1
          `,
          [eventId]
        );

        if (incidentResult.rows[0]) {
          const updatedIncidentResult = await client.query(
            `
              UPDATE incidents
              SET priority = $2
              WHERE id = $1
              RETURNING *
            `,
            [incidentResult.rows[0].id, mapPriority(severity)]
          );

          incident = updatedIncidentResult.rows[0];
        } else {
          const createdIncidentResult = await client.query(
            `
              INSERT INTO incidents (event_id, incident_type, priority, status)
              VALUES ($1, $2, $3, 'new')
              RETURNING *
            `,
            [eventId, mapIncidentType(eventType.code), mapPriority(severity)]
          );

          incident = createdIncidentResult.rows[0];
        }
      }

      return { eventId, incident };
    });

    return res.status(201).json(payload);
  } catch (error) {
    const statusCode =
      error.message === "Unknown source system." ||
      error.message === "Dictionary values not found."
        ? 404
        : error.message === "Invalid source credentials."
          ? 403
          : 500;

    return res.status(statusCode).json({ message: error.message });
  }
});

export default router;
