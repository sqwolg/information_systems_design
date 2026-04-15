import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:4000/api/v1",
});

export function setAuthToken(token) {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

export async function login(credentials) {
  const { data } = await api.post("/auth/login", credentials);
  return data;
}

export async function getDashboardData(filters = {}) {
  const [events, incidents, summary] = await Promise.all([
    api.get("/events", { params: { ...filters, limit: 8 } }),
    api.get("/incidents", { params: { districtId: filters.districtId, limit: 8 } }),
    api.get("/reports/summary", { params: filters }),
  ]);

  return {
    events: events.data,
    incidents: incidents.data,
    summary: summary.data,
  };
}

export async function getEvents(filters = {}) {
  const { data } = await api.get("/events", { params: filters });
  return data;
}

export async function getIncidents(filters = {}) {
  const { data } = await api.get("/incidents", { params: filters });
  return data;
}

export async function updateIncident(incidentId, payload) {
  const { data } = await api.patch(`/incidents/${incidentId}`, payload);
  return data;
}

export async function addIncidentComment(incidentId, comment) {
  const { data } = await api.post(`/incidents/${incidentId}/comments`, { comment });
  return data;
}

export async function getReportRows(filters = {}) {
  const { data } = await api.get("/reports/incidents", { params: filters });
  return data;
}

export async function exportReport(filters = {}) {
  const { data } = await api.get("/reports/incidents/export", {
    params: filters,
    responseType: "blob",
  });

  return data;
}

export async function getDictionaries() {
  const [districts, eventTypes, serviceUnits, sourceSystems] = await Promise.all([
    api.get("/dictionaries/districts"),
    api.get("/dictionaries/event-types"),
    api.get("/dictionaries/service-units"),
    api.get("/dictionaries/source-systems"),
  ]);

  return {
    districts: districts.data,
    eventTypes: eventTypes.data,
    serviceUnits: serviceUnits.data,
    sourceSystems: sourceSystems.data,
  };
}

export default api;
