import express from "express";
import { authenticateToken, requireRoles } from "../middleware/auth.js";
import { query, withTransaction } from "../db.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/", async (req, res) => {
  const { status, priority, districtId, limit = 50 } = req.query;
  const filters = [];
  const values = [];

  if (status) {
    values.push(status);
    filters.push(`i.status = $${values.length}`);
  }

  if (priority) {
    values.push(priority);
    filters.push(`i.priority = $${values.length}`);
  }

  if (districtId) {
    values.push(districtId);
    filters.push(`e.district_id = $${values.length}`);
  }

  values.push(Number(limit));

  const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

  try {
    const result = await query(
      `
        SELECT
          i.id,
          i.assigned_unit_id,
          i.assigned_user_id,
          i.incident_type,
          i.priority,
          i.status,
          i.opened_at,
          i.resolved_at,
          i.resolution_note,
          su.name AS assigned_unit_name,
          u.full_name AS assigned_user_name,
          e.title AS event_title,
          e.severity AS event_severity,
          d.name AS district_name
        FROM incidents i
        LEFT JOIN service_units su ON su.id = i.assigned_unit_id
        LEFT JOIN users u ON u.id = i.assigned_user_id
        LEFT JOIN events e ON e.id = i.event_id
        LEFT JOIN districts d ON d.id = e.district_id
        ${whereClause}
        ORDER BY i.opened_at DESC
        LIMIT $${values.length}
      `,
      values
    );

    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Failed to load incidents.", error: error.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const incidentResult = await query(
      `
        SELECT
          i.*,
          su.name AS assigned_unit_name,
          u.full_name AS assigned_user_name,
          e.title AS event_title,
          e.description AS event_description,
          e.latitude,
          e.longitude,
          d.name AS district_name
        FROM incidents i
        LEFT JOIN service_units su ON su.id = i.assigned_unit_id
        LEFT JOIN users u ON u.id = i.assigned_user_id
        LEFT JOIN events e ON e.id = i.event_id
        LEFT JOIN districts d ON d.id = e.district_id
        WHERE i.id = $1
      `,
      [req.params.id]
    );

    if (!incidentResult.rows.length) {
      return res.status(404).json({ message: "Incident not found." });
    }

    const historyResult = await query(
      `
        SELECT
          ih.id,
          ih.from_status,
          ih.to_status,
          ih.comment,
          ih.changed_at,
          u.full_name AS changed_by_user_name
        FROM incident_history ih
        JOIN users u ON u.id = ih.changed_by_user_id
        WHERE ih.incident_id = $1
        ORDER BY ih.changed_at DESC
      `,
      [req.params.id]
    );

    return res.json({
      ...incidentResult.rows[0],
      history: historyResult.rows,
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load incident.", error: error.message });
  }
});

router.patch("/:id", requireRoles("operator", "admin"), async (req, res) => {
  const { status, assignedUnitId, assignedUserId, resolutionNote, comment } = req.body;

  try {
    const updatedIncident = await withTransaction(async (client) => {
      const currentIncidentResult = await client.query(
        `
          SELECT *
          FROM incidents
          WHERE id = $1
        `,
        [req.params.id]
      );

      const currentIncident = currentIncidentResult.rows[0];

      if (!currentIncident) {
        throw new Error("Incident not found.");
      }

      const nextStatus = status || currentIncident.status;
      const resolvedAt =
        nextStatus === "resolved" || nextStatus === "closed"
          ? new Date()
          : currentIncident.resolved_at;

      const incidentResult = await client.query(
        `
          UPDATE incidents
          SET
            status = $2,
            assigned_unit_id = $3,
            assigned_user_id = $4,
            resolution_note = COALESCE($5, resolution_note),
            resolved_at = $6
          WHERE id = $1
          RETURNING *
        `,
        [
          req.params.id,
          nextStatus,
          assignedUnitId || currentIncident.assigned_unit_id,
          assignedUserId || currentIncident.assigned_user_id,
          resolutionNote || null,
          resolvedAt,
        ]
      );

      if (
        status ||
        assignedUnitId ||
        assignedUserId ||
        resolutionNote ||
        comment
      ) {
        await client.query(
          `
            INSERT INTO incident_history (
              incident_id,
              changed_by_user_id,
              from_status,
              to_status,
              comment
            )
            VALUES ($1, $2, $3, $4, $5)
          `,
          [
            req.params.id,
            req.user.id,
            currentIncident.status,
            nextStatus,
            comment || resolutionNote || "Incident updated.",
          ]
        );
      }

      return incidentResult.rows[0];
    });

    return res.json(updatedIncident);
  } catch (error) {
    if (error.message === "Incident not found.") {
      return res.status(404).json({ message: error.message });
    }

    return res.status(500).json({ message: "Failed to update incident.", error: error.message });
  }
});

router.post("/:id/comments", requireRoles("operator", "admin"), async (req, res) => {
  const { comment } = req.body;

  if (!comment) {
    return res.status(400).json({ message: "Comment is required." });
  }

  try {
    const incidentResult = await query(
      `
        SELECT status
        FROM incidents
        WHERE id = $1
      `,
      [req.params.id]
    );

    const incident = incidentResult.rows[0];

    if (!incident) {
      return res.status(404).json({ message: "Incident not found." });
    }

    const historyResult = await query(
      `
        INSERT INTO incident_history (
          incident_id,
          changed_by_user_id,
          from_status,
          to_status,
          comment
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `,
      [req.params.id, req.user.id, incident.status, incident.status, comment]
    );

    return res.status(201).json(historyResult.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: "Failed to save comment.", error: error.message });
  }
});

export default router;
