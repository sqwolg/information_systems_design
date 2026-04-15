import express from "express";
import { authenticateToken, requireRoles } from "../middleware/auth.js";
import { query } from "../db.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/dictionaries/districts", async (_req, res) => {
  try {
    const result = await query("SELECT id, code, name FROM districts ORDER BY name");
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Failed to load districts.", error: error.message });
  }
});

router.get("/dictionaries/event-types", async (_req, res) => {
  try {
    const result = await query("SELECT id, code, name FROM event_types ORDER BY name");
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Failed to load event types.", error: error.message });
  }
});

router.get("/dictionaries/service-units", async (_req, res) => {
  try {
    const result = await query(
      "SELECT id, code, name, responsibility FROM service_units ORDER BY name"
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Failed to load service units.", error: error.message });
  }
});

router.get("/dictionaries/source-systems", async (_req, res) => {
  try {
    const result = await query(
      "SELECT id, code, name, source_type, base_url, is_active, created_at FROM source_systems ORDER BY name"
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Failed to load source systems.", error: error.message });
  }
});

router.post(
  "/admin/source-systems",
  requireRoles("admin"),
  async (req, res) => {
    const { code, name, sourceType, baseUrl, apiKey } = req.body;

    if (!code || !name || !sourceType || !apiKey) {
      return res
        .status(400)
        .json({ message: "Code, name, sourceType and apiKey are required." });
    }

    try {
      const result = await query(
        `
          INSERT INTO source_systems (code, name, source_type, base_url, api_key)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING id, code, name, source_type, base_url, is_active, created_at
        `,
        [code, name, sourceType, baseUrl || null, apiKey]
      );

      return res.status(201).json(result.rows[0]);
    } catch (error) {
      return res.status(500).json({ message: "Failed to create source system.", error: error.message });
    }
  }
);

export default router;
