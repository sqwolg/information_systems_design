import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addIncidentComment,
  exportReport,
  getDashboardData,
  getDictionaries,
  getEvents,
  getIncidents,
  getReportRows,
  login,
  setAuthToken,
  updateIncident,
} from "./api";

const tabs = [
  { id: "dashboard", label: "Dashboard" },
  { id: "events", label: "Events" },
  { id: "incidents", label: "Incidents" },
  { id: "reports", label: "Reports" },
];

const defaultAuth = {
  token: "",
  user: null,
};

function formatDate(value) {
  if (!value) {
    return "—";
  }

  return new Date(value).toLocaleString();
}

function metricValue(value) {
  return value ?? "0";
}

function App() {
  const [auth, setAuth] = useState(() => {
    const saved = localStorage.getItem("citypulse-auth");
    return saved ? JSON.parse(saved) : defaultAuth;
  });
  const [activeTab, setActiveTab] = useState("dashboard");
  const [loginForm, setLoginForm] = useState({
    email: "operator@citypulse.local",
    password: "operator123",
  });
  const [filters, setFilters] = useState({
    districtId: "",
    eventTypeId: "",
    dateFrom: "",
    dateTo: "",
  });
  const [dashboard, setDashboard] = useState({
    events: [],
    incidents: [],
    summary: {},
  });
  const [events, setEvents] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [reportRows, setReportRows] = useState([]);
  const [dictionaries, setDictionaries] = useState({
    districts: [],
    eventTypes: [],
    serviceUnits: [],
    sourceSystems: [],
  });
  const [commentDrafts, setCommentDrafts] = useState({});
  const [incidentEdits, setIncidentEdits] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setAuthToken(auth.token);

    if (auth.token) {
      localStorage.setItem("citypulse-auth", JSON.stringify(auth));
    } else {
      localStorage.removeItem("citypulse-auth");
    }
  }, [auth]);

  const canEditIncidents = useMemo(
    () => ["operator", "admin"].includes(auth.user?.role),
    [auth.user]
  );

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [dictionaryData, dashboardData, eventsData, incidentsData, reportsData] =
        await Promise.all([
          getDictionaries(),
          getDashboardData(filters),
          getEvents(filters),
          getIncidents({ districtId: filters.districtId }),
          getReportRows(filters),
        ]);

      setDictionaries(dictionaryData);
      setDashboard(dashboardData);
      setEvents(eventsData);
      setIncidents(incidentsData);
      setReportRows(reportsData);
      setIncidentEdits(
        Object.fromEntries(
          incidentsData.map((incident) => [
            incident.id,
            {
              status: incident.status,
              assignedUnitId: incident.assigned_unit_id || "",
            },
          ])
        )
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Failed to load CityPulse data. Check backend and database."
      );
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (!auth.token) {
      return undefined;
    }

    loadAllData();

    const intervalId = window.setInterval(() => {
      loadAllData();
    }, 15000);

    return () => window.clearInterval(intervalId);
  }, [auth.token, loadAllData]);

  async function handleLogin(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const data = await login(loginForm);
      setAuth(data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    setAuth(defaultAuth);
    setActiveTab("dashboard");
  }

  async function applyFilters(event) {
    event.preventDefault();
    await loadAllData();
  }

  async function handleIncidentSave(incidentId) {
    setLoading(true);
    setError("");

    try {
      const edit = incidentEdits[incidentId];
      await updateIncident(incidentId, {
        status: edit.status,
        assignedUnitId: edit.assignedUnitId || null,
        comment: "Incident updated from the MVP dashboard.",
      });
      await loadAllData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Failed to update incident.");
    } finally {
      setLoading(false);
    }
  }

  async function handleAddComment(incidentId) {
    const comment = commentDrafts[incidentId];

    if (!comment) {
      return;
    }

    setLoading(true);
    setError("");

    try {
      await addIncidentComment(incidentId, comment);
      setCommentDrafts((current) => ({ ...current, [incidentId]: "" }));
      await loadAllData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Failed to add comment.");
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    try {
      const blob = await exportReport(filters);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "citypulse-report.csv";
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Failed to export report.");
    }
  }

  if (!auth.token) {
    return (
      <main className="page login-page">
        <section className="login-card">
          <div>
            <p className="eyebrow">CityPulse</p>
            <h1>Urban operations MVP</h1>
            <p className="muted">
              Single operator portal for events, incidents and lightweight city
              analytics.
            </p>
          </div>

          <form className="stack" onSubmit={handleLogin}>
            <label>
              Email
              <input
                type="email"
                value={loginForm.email}
                onChange={(event) =>
                  setLoginForm((current) => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={loginForm.password}
                onChange={(event) =>
                  setLoginForm((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
              />
            </label>

            <button type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="credentials">
            <strong>Demo users</strong>
            <span>`operator@citypulse.local / operator123`</span>
            <span>`analyst@citypulse.local / analyst123`</span>
            <span>`admin@citypulse.local / admin123`</span>
          </div>

          {error ? <p className="error">{error}</p> : null}
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="topbar">
        <div>
          <p className="eyebrow">CityPulse MVP</p>
          <h1>City operations control room</h1>
          <p className="muted">
            Logged in as {auth.user.fullName} ({auth.user.role})
          </p>
        </div>

        <div className="topbar-actions">
          <button className="ghost-button" onClick={loadAllData} disabled={loading}>
            Refresh
          </button>
          <button className="ghost-button" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <section className="panel">
        <form className="filters" onSubmit={applyFilters}>
          <label>
            District
            <select
              value={filters.districtId}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  districtId: event.target.value,
                }))
              }
            >
              <option value="">All districts</option>
              {dictionaries.districts.map((district) => (
                <option key={district.id} value={district.id}>
                  {district.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Event type
            <select
              value={filters.eventTypeId}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  eventTypeId: event.target.value,
                }))
              }
            >
              <option value="">All types</option>
              {dictionaries.eventTypes.map((eventType) => (
                <option key={eventType.id} value={eventType.id}>
                  {eventType.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            From
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  dateFrom: event.target.value,
                }))
              }
            />
          </label>

          <label>
            To
            <input
              type="date"
              value={filters.dateTo}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  dateTo: event.target.value,
                }))
              }
            />
          </label>

          <button type="submit" disabled={loading}>
            Apply filters
          </button>
        </form>
      </section>

      <nav className="tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={activeTab === tab.id ? "tab active" : "tab"}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {error ? <p className="error panel">{error}</p> : null}

      {activeTab === "dashboard" ? (
        <>
          <section className="metrics">
            <article className="metric-card">
              <span>Total incidents</span>
              <strong>{metricValue(dashboard.summary.total_incidents)}</strong>
            </article>
            <article className="metric-card">
              <span>Active incidents</span>
              <strong>{metricValue(dashboard.summary.active_incidents)}</strong>
            </article>
            <article className="metric-card">
              <span>Resolved incidents</span>
              <strong>{metricValue(dashboard.summary.resolved_incidents)}</strong>
            </article>
            <article className="metric-card">
              <span>Avg response (h)</span>
              <strong>{metricValue(dashboard.summary.avg_response_hours)}</strong>
            </article>
          </section>

          <section className="dashboard-grid">
            <article className="panel">
              <div className="section-title">
                <h2>Recent events</h2>
                <span>{dashboard.events.length} visible</span>
              </div>
              <div className="list">
                {dashboard.events.map((eventItem) => (
                  <div className="list-item" key={eventItem.id}>
                    <div>
                      <strong>{eventItem.title}</strong>
                      <p className="muted">
                        {eventItem.event_type_name} · {eventItem.district_name}
                      </p>
                    </div>
                    <div className="list-meta">
                      <span className={`badge ${eventItem.severity}`}>
                        {eventItem.severity}
                      </span>
                      <span>{formatDate(eventItem.occurred_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </article>

            <article className="panel">
              <div className="section-title">
                <h2>Active work queue</h2>
                <span>{dashboard.incidents.length} visible</span>
              </div>
              <div className="list">
                {dashboard.incidents.map((incident) => (
                  <div className="list-item" key={incident.id}>
                    <div>
                      <strong>{incident.event_title}</strong>
                      <p className="muted">
                        {incident.district_name} · {incident.assigned_unit_name || "Unassigned"}
                      </p>
                    </div>
                    <div className="list-meta">
                      <span className={`badge ${incident.priority}`}>{incident.priority}</span>
                      <span>{incident.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>
        </>
      ) : null}

      {activeTab === "events" ? (
        <section className="panel">
          <div className="section-title">
            <h2>City events</h2>
            <span>{events.length} records</span>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Severity</th>
                  <th>District</th>
                  <th>Occurred at</th>
                  <th>Coordinates</th>
                </tr>
              </thead>
              <tbody>
                {events.map((eventItem) => (
                  <tr key={eventItem.id}>
                    <td>
                      <strong>{eventItem.title}</strong>
                      <div className="muted">{eventItem.description}</div>
                    </td>
                    <td>{eventItem.event_type_name}</td>
                    <td>
                      <span className={`badge ${eventItem.severity}`}>
                        {eventItem.severity}
                      </span>
                    </td>
                    <td>{eventItem.district_name}</td>
                    <td>{formatDate(eventItem.occurred_at)}</td>
                    <td>
                      {eventItem.latitude && eventItem.longitude
                        ? `${eventItem.latitude}, ${eventItem.longitude}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {activeTab === "incidents" ? (
        <section className="panel">
          <div className="section-title">
            <h2>Incident management</h2>
            <span>{incidents.length} records</span>
          </div>

          <div className="incident-grid">
            {incidents.map((incident) => (
              <article className="incident-card" key={incident.id}>
                <div className="section-title">
                  <div>
                    <h3>{incident.event_title}</h3>
                    <p className="muted">
                      {incident.district_name} · {incident.incident_type}
                    </p>
                  </div>
                  <span className={`badge ${incident.priority}`}>{incident.priority}</span>
                </div>

                <div className="incident-meta">
                  <span>Status: {incident.status}</span>
                  <span>Opened: {formatDate(incident.opened_at)}</span>
                  <span>Assigned: {incident.assigned_unit_name || "Not assigned"}</span>
                </div>

                {canEditIncidents ? (
                  <div className="stack">
                    <label>
                      Status
                      <select
                        value={incidentEdits[incident.id]?.status || incident.status}
                        onChange={(event) =>
                          setIncidentEdits((current) => ({
                            ...current,
                            [incident.id]: {
                              ...current[incident.id],
                              status: event.target.value,
                            },
                          }))
                        }
                      >
                        <option value="new">new</option>
                        <option value="in_progress">in_progress</option>
                        <option value="resolved">resolved</option>
                        <option value="closed">closed</option>
                      </select>
                    </label>

                    <label>
                      Assigned unit
                      <select
                        value={
                          incidentEdits[incident.id]?.assignedUnitId ||
                          incident.assigned_unit_id ||
                          ""
                        }
                        onChange={(event) =>
                          setIncidentEdits((current) => ({
                            ...current,
                            [incident.id]: {
                              ...current[incident.id],
                              assignedUnitId: event.target.value,
                            },
                          }))
                        }
                      >
                        <option value="">Unassigned</option>
                        {dictionaries.serviceUnits.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <button onClick={() => handleIncidentSave(incident.id)} disabled={loading}>
                      Save incident
                    </button>

                    <label>
                      Comment
                      <textarea
                        rows="3"
                        value={commentDrafts[incident.id] || ""}
                        onChange={(event) =>
                          setCommentDrafts((current) => ({
                            ...current,
                            [incident.id]: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <button
                      className="ghost-button"
                      onClick={() => handleAddComment(incident.id)}
                      disabled={loading || !commentDrafts[incident.id]}
                    >
                      Add comment
                    </button>
                  </div>
                ) : (
                  <p className="muted">
                    Analyst mode is read-only. Switch to operator or admin to update incidents.
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {activeTab === "reports" ? (
        <section className="panel">
          <div className="section-title">
            <h2>Operational reports</h2>
            <button className="ghost-button" onClick={handleExport}>
              Export CSV
            </button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>District</th>
                  <th>Event type</th>
                  <th>Total incidents</th>
                  <th>Active</th>
                  <th>Resolved</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map((row, index) => (
                  <tr key={`${row.district_name}-${row.event_type_name}-${index}`}>
                    <td>{row.district_name}</td>
                    <td>{row.event_type_name}</td>
                    <td>{row.incidents_count}</td>
                    <td>{row.active_count}</td>
                    <td>{row.resolved_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </main>
  );
}

export default App;
