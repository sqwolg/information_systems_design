import express from "express";
import cors from "cors";
import authRouter from "./routes/auth.js";
import eventsRouter from "./routes/events.js";
import incidentsRouter from "./routes/incidents.js";
import reportsRouter from "./routes/reports.js";
import dictionariesRouter from "./routes/dictionaries.js";
import ingestionRouter from "./routes/ingestion.js";
import { config } from "./config.js";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "citypulse-backend" });
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/events", eventsRouter);
app.use("/api/v1/incidents", incidentsRouter);
app.use("/api/v1/reports", reportsRouter);
app.use("/api/v1", dictionariesRouter);
app.use("/api/v1", ingestionRouter);

app.use((error, _req, res, _next) => {
  return res.status(500).json({
    message: "Unexpected server error.",
    error: error.message,
  });
});

app.listen(config.port, () => {
  console.log(`CityPulse backend is running on http://localhost:${config.port}`);
});
