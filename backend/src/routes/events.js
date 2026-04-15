import express from "express";
import { authenticateToken } from "../middleware/auth.js";
import { query } from "../db.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/", async (req, res) => {
  const {
    districtId,
    eventTypeId,
    severity,
    status,
    limit = 50,
  } = req.query;

  const filters = [];
  const values = [];

  if (districtId) {
    values.push(districtId);
    filters.push(`e.district_id = $${values.length}`);
  }

  if (eventTypeId) {
    values.push(eventTypeId);
    filters.push(`e.event_type_id = $${values.length}`);
  }

  if (severity) {
    values.push(severity);
    filters.push(`e.severity = $${values.length}`);
  }

  if (status) {
    values.push(status);
    filters.push(`e.status = $${values.length}`);
  }

  values.push(Number(limit));

  const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

  try {
    const result = await query(
      `
        SELECT
          e.id,
          e.external_event_id,
          e.severity,
          e.status,
          e.title,
          e.description,
          e.occurred_at,
          e.received_at,
          e.latitude,
          e.longitude,
          d.name AS district_name,
          et.name AS event_type_name,
          et.code AS event_type_code,
          ss.name AS source_system_name
        FROM events e
        JOIN districts d ON d.id = e.district_id
        JOIN event_types et ON et.id = e.event_type_id
        JOIN source_systems ss ON ss.id = e.source_system_id
        ${whereClause}
        ORDER BY e.occurred_at DESC
        LIMIT $${values.length}
      `,
      values
    );

    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Failed to load events.", error: error.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const eventResult = await query(
      `
        SELECT
          e.*,
          d.name AS district_name,
          et.name AS event_type_name,
          et.code AS event_type_code,
          ss.name AS source_system_name
        FROM events e
        JOIN districts d ON d.id = e.district_id
        JOIN event_types et ON et.id = e.event_type_id
        JOIN source_systems ss ON ss.id = e.source_system_id
        WHERE e.id = $1
      `,
      [req.params.id]
    );

    if (!eventResult.rows.length) {
      return res.status(404).json({ message: "Event not found." });
    }

    const incidentResult = await query(
      `
        SELECT id, incident_type, priority, status, opened_at, resolved_at
        FROM incidents
        WHERE event_id = $1
      `,
      [req.params.id]
    );

    return res.json({
      ...eventResult.rows[0],
      incidents: incidentResult.rows,
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load event.", error: error.message });
  }
});

export default router;
