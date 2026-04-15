import express from "express";
import { authenticateToken } from "../middleware/auth.js";
import { query } from "../db.js";

const router = express.Router();

router.use(authenticateToken);

function buildReportFilters(params) {
  const filters = [];
  const values = [];

  if (params.districtId) {
    values.push(params.districtId);
    filters.push(`e.district_id = $${values.length}`);
  }

  if (params.eventTypeId) {
    values.push(params.eventTypeId);
    filters.push(`e.event_type_id = $${values.length}`);
  }

  if (params.dateFrom) {
    values.push(params.dateFrom);
    filters.push(`e.occurred_at >= $${values.length}`);
  }

  if (params.dateTo) {
    values.push(params.dateTo);
    filters.push(`e.occurred_at <= $${values.length}`);
  }

  return {
    values,
    whereClause: filters.length ? `WHERE ${filters.join(" AND ")}` : "",
  };
}

router.get("/summary", async (req, res) => {
  const { values, whereClause } = buildReportFilters(req.query);

  try {
    const summaryResult = await query(
      `
        WITH first_response AS (
          SELECT
            incident_id,
            MIN(changed_at) AS first_response_at
          FROM incident_history
          WHERE to_status = 'in_progress'
          GROUP BY incident_id
        )
        SELECT
          COUNT(i.id) AS total_incidents,
          COUNT(*) FILTER (WHERE i.status IN ('new', 'in_progress')) AS active_incidents,
          COUNT(*) FILTER (WHERE i.status IN ('resolved', 'closed')) AS resolved_incidents,
          ROUND(AVG(EXTRACT(EPOCH FROM (fr.first_response_at - i.opened_at)) / 3600)
            FILTER (WHERE fr.first_response_at IS NOT NULL)::numeric, 2) AS avg_response_hours,
          ROUND(AVG(EXTRACT(EPOCH FROM (i.resolved_at - i.opened_at)) / 3600)
            FILTER (WHERE i.resolved_at IS NOT NULL)::numeric, 2) AS avg_resolution_hours
        FROM incidents i
        LEFT JOIN events e ON e.id = i.event_id
        LEFT JOIN first_response fr ON fr.incident_id = i.id
        ${whereClause}
      `,
      values
    );

    return res.json(summaryResult.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: "Failed to build summary report.", error: error.message });
  }
});

router.get("/incidents", async (req, res) => {
  const { values, whereClause } = buildReportFilters(req.query);

  try {
    const result = await query(
      `
        SELECT
          d.name AS district_name,
          et.name AS event_type_name,
          COUNT(i.id) AS incidents_count,
          COUNT(*) FILTER (WHERE i.status IN ('new', 'in_progress')) AS active_count,
          COUNT(*) FILTER (WHERE i.status IN ('resolved', 'closed')) AS resolved_count
        FROM incidents i
        LEFT JOIN events e ON e.id = i.event_id
        LEFT JOIN districts d ON d.id = e.district_id
        LEFT JOIN event_types et ON et.id = e.event_type_id
        ${whereClause}
        GROUP BY d.name, et.name
        ORDER BY d.name, et.name
      `,
      values
    );

    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Failed to build incidents report.", error: error.message });
  }
});

router.get("/incidents/export", async (req, res) => {
  const { values, whereClause } = buildReportFilters(req.query);

  try {
    const result = await query(
      `
        SELECT
          d.name AS district_name,
          et.name AS event_type_name,
          COUNT(i.id) AS incidents_count,
          COUNT(*) FILTER (WHERE i.status IN ('new', 'in_progress')) AS active_count,
          COUNT(*) FILTER (WHERE i.status IN ('resolved', 'closed')) AS resolved_count
        FROM incidents i
        LEFT JOIN events e ON e.id = i.event_id
        LEFT JOIN districts d ON d.id = e.district_id
        LEFT JOIN event_types et ON et.id = e.event_type_id
        ${whereClause}
        GROUP BY d.name, et.name
        ORDER BY d.name, et.name
      `,
      values
    );

    const csvHeader = "district,eventType,incidents,active,resolved";
    const csvRows = result.rows.map((row) =>
      [
        row.district_name,
        row.event_type_name,
        row.incidents_count,
        row.active_count,
        row.resolved_count,
      ].join(",")
    );

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=citypulse-report.csv");

    return res.send([csvHeader, ...csvRows].join("\n"));
  } catch (error) {
    return res.status(500).json({ message: "Failed to export report.", error: error.message });
  }
});

export default router;
