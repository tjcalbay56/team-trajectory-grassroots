
import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
  addDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp
} from "firebase/firestore";
import {
  Activity,
  CalendarDays,
  Clock3,
  LogOut,
  Users,
  ShieldCheck,
  AlertCircle,
  Plus,
  Pencil,
  Trash2,
  X,
  Trophy
} from "lucide-react";
import { auth, db, firebaseReady } from "./firebase";

const eventOptions = [
  "100m", "200m", "400m", "800m", "1500m", "3000m",
  "Long Jump", "High Jump", "Triple Jump",
  "Shot Put", "Discus Throw", "Javelin Throw", "Multi-event"
];

const runningEvents = [
  "100m", "200m", "400m", "800m", "1500m", "3000m"
];

const emptyAthlete = {
  name: "",
  birthDate: "",
  gender: "",
  ageGroup: "",
  event1: "",
  event2: "",
  event3: ""
};

const emptyRecord = {
  athleteId: "",
  event: "",
  competition: "",
  date: "",
  result: "",
  timingType: "Electronic"
};

// Parse running times and field-event distances separately.
function parsePerformanceResult(value, event = "") {
  const cleaned = String(value || "").trim().replace(/,/g, "");

  if (!cleaned) return NaN;

  // Running events: SS.mmm or MM:SS.mmm
  if (runningEvents.includes(event)) {
    if (cleaned.includes(":")) {
      const match = cleaned.match(
        /^(\d+):(\d{1,2})(?:\.(\d{1,3}))?$/
      );

      if (!match) return NaN;

      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const milliseconds = Number(
        (match[3] || "0").padEnd(3, "0")
      );

      if (seconds >= 60) return NaN;

      return minutes * 60 + seconds + milliseconds / 1000;
    }

    const match = cleaned.match(/^(\d+)(?:\.(\d{1,3}))?$/);

    if (!match) return NaN;

    const seconds = Number(match[1]);
    const milliseconds = Number(
      (match[2] || "0").padEnd(3, "0")
    );

    return seconds + milliseconds / 1000;
  }

  // Field events: distance or points, e.g. 5.20m or 10.50
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?\s*m?$/i);

  if (!match) return NaN;

  return Number(cleaned.replace(/m$/i, "").trim());
}

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [athletes, setAthletes] = useState([]);
  const [records, setRecords] = useState([]);
  const [requests, setRequests] = useState([]);

  const [tab, setTab] = useState("overview");

  const [showAthleteForm, setShowAthleteForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [athleteForm, setAthleteForm] = useState(emptyAthlete);
  const [savingAthlete, setSavingAthlete] = useState(false);

  const [showRecordForm, setShowRecordForm] = useState(false);
  const [recordForm, setRecordForm] = useState(emptyRecord);
  const [savingRecord, setSavingRecord] = useState(false);

  const [recordAgeFilter, setRecordAgeFilter] = useState("All");
  const [recordEventFilter, setRecordEventFilter] = useState("All");

  useEffect(() => {
    if (!auth || !db) return;

    return onAuthStateChanged(auth, async currentUser => {
      setUser(currentUser);
      setProfile(null);
      setError("");

      if (currentUser) {
        try {
          const snapshot = await getDoc(
            doc(db, "users", currentUser.uid)
          );

          setProfile(
            snapshot.exists() ? snapshot.data() : null
          );
        } catch (e) {
          setError("Profile error: " + e.message);
        }
      }
    });
  }, []);

  async function loadTeamData() {
    if (!db) return;

    try {
      const [a, r, q] = await Promise.all([
        getDocs(query(collection(db, "athletes"), limit(20))),
        getDocs(query(collection(db, "performanceRecords"), limit(50))),
        getDocs(query(collection(db, "absenceRequests"), limit(50)))
      ]);

      setAthletes(
        a.docs.map(d => ({ id: d.id, ...d.data() }))
      );

      setRecords(
        r.docs.map(d => ({ id: d.id, ...d.data() }))
      );

      setRequests(
        q.docs.map(d => ({ id: d.id, ...d.data() }))
      );
    } catch (e) {
      setError("Could not load team data: " + e.message);
    }
  }

  useEffect(() => {
    if (user && profile?.role === "coach") {
      loadTeamData();
    }
  }, [user, profile]);

  async function login(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
    } catch (e) {
      setError(e.code || e.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    try {
      await signOut(auth);
      setPassword("");
      setProfile(null);
    } catch (e) {
      setError(e.message);
    }
  }

  function getAthleteEvents(athlete) {
    if (Array.isArray(athlete.events) && athlete.events.length) {
      return athlete.events;
    }

    return athlete.primaryEvent
      ? [athlete.primaryEvent]
      : [];
  }

  function openAddAthlete() {
    setEditingId(null);
    setAthleteForm(emptyAthlete);
    setShowAthleteForm(true);
    setError("");
  }

  function openEditAthlete(athlete) {
    const events = getAthleteEvents(athlete);

    setEditingId(athlete.id);

    setAthleteForm({
      name: athlete.name || "",
      birthDate: athlete.birthDate || "",
      gender: athlete.gender || "",
      ageGroup: athlete.ageGroup || "",
      event1: events[0] || "",
      event2: events[1] || "",
      event3: events[2] || ""
    });

    setShowAthleteForm(true);
    setError("");
  }

  async function saveAthlete(e) {
    e.preventDefault();

    if (profile?.role !== "coach") return;

    if (!athleteForm.name.trim() || !athleteForm.event1) {
      setError("Please enter the athlete's name and Event 1.");
      return;
    }

    const events = [
      athleteForm.event1,
      athleteForm.event2,
      athleteForm.event3
    ].filter(Boolean);

    if (new Set(events).size !== events.length) {
      setError("Please select different events.");
      return;
    }

    if (!editingId && athletes.length >= 20) {
      setError("Maximum of 20 athletes reached.");
      return;
    }

    setSavingAthlete(true);
    setError("");

    try {
      const data = {
        name: athleteForm.name.trim(),
        birthDate: athleteForm.birthDate,
        gender: athleteForm.gender,
        ageGroup: athleteForm.ageGroup,
        events,
        primaryEvent: athleteForm.event1,
        updatedAt: serverTimestamp()
      };

      if (editingId) {
        await updateDoc(
          doc(db, "athletes", editingId),
          data
        );
      } else {
        await addDoc(
          collection(db, "athletes"),
          {
            ...data,
            createdAt: serverTimestamp()
          }
        );
      }

      setShowAthleteForm(false);
      setEditingId(null);
      setAthleteForm(emptyAthlete);

      await loadTeamData();
    } catch (e) {
      setError("Could not save athlete: " + e.message);
    } finally {
      setSavingAthlete(false);
    }
  }

  async function removeAthlete(athlete) {
    if (profile?.role !== "coach") return;

    if (!window.confirm(
      `Delete ${athlete.name}? This cannot be undone.`
    )) return;

    try {
      await deleteDoc(
        doc(db, "athletes", athlete.id)
      );

      await loadTeamData();
      setError("");
    } catch (e) {
      setError("Could not delete athlete: " + e.message);
    }
  }

  function updateEvent(field, value) {
    setAthleteForm(previous => ({
      ...previous,
      [field]: value
    }));
  }

  function eventSelect(field, label, required = false) {
    const currentValue = athleteForm[field];

    const otherValues = [
      athleteForm.event1,
      athleteForm.event2,
      athleteForm.event3
    ].filter(Boolean);

    return (
      <label>
        {label} {required ? "*" : "(Optional)"}

        <select
          required={required}
          value={currentValue}
          onChange={e => updateEvent(field, e.target.value)}
        >
          <option value="">
            {required ? "Select event" : "No event selected"}
          </option>

          {eventOptions.map(event => (
            <option
              key={event}
              value={event}
              disabled={
                event !== currentValue &&
                otherValues.includes(event)
              }
            >
              {event}
            </option>
          ))}
        </select>
      </label>
    );
  }

  function openAddRecord() {
    setRecordForm(emptyRecord);
    setShowRecordForm(true);
    setError("");
  }

  function updateRecordField(field, value) {
    setRecordForm(previous => ({
      ...previous,
      [field]: value
    }));
  }

  // AUTOMATIC PERSONAL BEST
  async function saveRecord(e) {
    e.preventDefault();

    if (profile?.role !== "coach") return;

    const athlete = athletes.find(
      a => a.id === recordForm.athleteId
    );

    if (!athlete) {
      setError("Please select an athlete.");
      return;
    }

    if (
      !recordForm.event ||
      !recordForm.date ||
      !recordForm.result.trim()
    ) {
      setError("Please complete the event, date, and result.");
      return;
    }

    if (!getAthleteEvents(athlete).includes(recordForm.event)) {
      setError(
        "Please select one of the athlete's registered events."
      );
      return;
    }

    const newValue = parsePerformanceResult(
      recordForm.result,
      recordForm.event
    );

    if (!Number.isFinite(newValue) || newValue <= 0) {
      setError(
        "Invalid result. Running: 12.345 or 01:02.345. Field events: 5.20."
      );
      return;
    }

    setSavingRecord(true);
    setError("");

    try {
      // Fetch all records for this athlete.
      // Filter by event locally to avoid a composite-index requirement.
      const previousSnapshot = await getDocs(
        query(
          collection(db, "performanceRecords"),
          where("athleteId", "==", athlete.id)
        )
      );

      const comparableRecords = previousSnapshot.docs
        .map(recordDoc => ({
          id: recordDoc.id,
          ...recordDoc.data()
        }))
        .filter(record => {
          const oldTimingType =
            record.timingType || "Electronic";

          return (
            record.event === recordForm.event &&
            oldTimingType === recordForm.timingType
          );
        })
        .map(record => ({
          ...record,
          numericResult: parsePerformanceResult(
            record.result || record.time,
            record.event
          )
        }))
        .filter(record =>
          Number.isFinite(record.numericResult) &&
          record.numericResult > 0
        );

      // Running: lower is better.
      // Jumps and throws: higher is better.
      const lowerIsBetter = runningEvents.includes(
        recordForm.event
      );

      let currentBest = null;

      comparableRecords.forEach(record => {
        if (currentBest === null) {
          currentBest = record.numericResult;
          return;
        }

        if (
          lowerIsBetter &&
          record.numericResult < currentBest
        ) {
          currentBest = record.numericResult;
        }

        if (
          !lowerIsBetter &&
          record.numericResult > currentBest
        ) {
          currentBest = record.numericResult;
        }
      });

      const isNewPersonalBest =
        currentBest === null ||
        (
          lowerIsBetter
            ? newValue < currentBest
            : newValue > currentBest
        );

      const batch = writeBatch(db);

      const newRecordRef = doc(
        collection(db, "performanceRecords")
      );

      batch.set(newRecordRef, {
        athleteId: athlete.id,
        athleteName: athlete.name,
        ageGroup: athlete.ageGroup || "",
        event: recordForm.event,
        competition: recordForm.competition.trim(),
        date: recordForm.date,
        result: recordForm.result.trim(),
        time: recordForm.result.trim(),
        timingType: recordForm.timingType,
        personalBest: isNewPersonalBest,
        createdAt: serverTimestamp()
      });

      if (isNewPersonalBest) {
        comparableRecords
          .filter(record => record.personalBest === true)
          .forEach(record => {
            batch.update(
              doc(db, "performanceRecords", record.id),
              {
                personalBest: false
              }
            );
          });
      }

      await batch.commit();

      setShowRecordForm(false);
      setRecordForm(emptyRecord);

      await loadTeamData();

      if (isNewPersonalBest) {
        alert("New Personal Best! Congratulations!");
      } else {
        alert("Performance record saved successfully.");
      }
    } catch (e) {
      setError(
        "Could not save performance record: " + e.message
      );
    } finally {
      setSavingRecord(false);
    }
  }

  async function removeRecord(record) {
    if (profile?.role !== "coach") return;

    if (!window.confirm("Delete this performance record?")) {
      return;
    }

    try {
      await deleteDoc(
        doc(db, "performanceRecords", record.id)
      );

      await loadTeamData();
      setError("");
    } catch (e) {
      setError("Could not delete record: " + e.message);
    }
  }

  if (!firebaseReady) {
    return (
      <main className="center">
        <section className="card">
          <Activity />
          <h1>Firebase connection needed</h1>
          <p>Please check the Firebase configuration.</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="center">
        <section className="card">
          <div className="brand">
            <Activity /> TEAM <b>TraJectory</b>
          </div>

          <small>GRASSROOTS TRACK & FIELD</small>
          <h1>Welcome back</h1>
          <p>Sign in to your team account.</p>

          <form onSubmit={login}>
            <label>
              Email address
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </label>

            <label>
              Password
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </label>

            {error && <p className="error">{error}</p>}

            <button disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="tiny">
            Accounts are created and managed by the Coach.
          </p>
        </section>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="center">
        <section className="card">
          <ShieldCheck />
          <h1>Account setup pending</h1>
          <p>Your team role has not been assigned correctly.</p>

          {error && <p className="error">{error}</p>}

          <button onClick={logout}>Sign out</button>
        </section>
      </main>
    );
  }

  const coach = profile.role === "coach";

  const titles = {
    overview: "Dashboard",
    athletes: "Athlete Management",
    records: "Performance Records",
    requests: "Absence Requests"
  };

  const ageGroupOptions = [
    ...new Set([
      ...athletes.map(a => a.ageGroup),
      ...records.map(r => r.ageGroup)
    ].filter(Boolean))
  ].sort();

  const filteredRecords = [...records]
    .filter(record => {
      const athlete = athletes.find(
        a => a.id === record.athleteId
      );

      const ageGroup =
        record.ageGroup || athlete?.ageGroup || "";

      const matchesAge =
        recordAgeFilter === "All" ||
        ageGroup === recordAgeFilter;

      const matchesEvent =
        recordEventFilter === "All" ||
        record.event === recordEventFilter;

      return matchesAge && matchesEvent;
    })
    .sort((a, b) =>
      (b.date || "").localeCompare(a.date || "")
    );

  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <Activity /> Tra<b>Jectory</b>
        </div>

        <small>GRASSROOTS</small>

        <nav>
          {[
            ["overview", "Overview", Activity],
            ["athletes", "Athletes", Users],
            ["records", "Performance records", Clock3],
            ["requests", "Absence requests", CalendarDays]
          ].map(([id, label, Icon]) => (
            <button
              className={tab === id ? "active" : ""}
              onClick={() => setTab(id)}
              key={id}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>

        <div className="account">
          <b>{profile.name || user.email}</b>
          <small>{profile.role}</small>

          <button onClick={logout}>
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <main className="main">
        <header>
          <div>
            <small>TEAM MANAGEMENT</small>
            <h1>{titles[tab]}</h1>
          </div>

          <span>{coach ? "COACH" : "ATHLETE"}</span>
        </header>

        {error && (
          <p className="error">
            <AlertCircle size={16} /> {error}
          </p>
        )}

        {!coach && (
          <p className="notice">
            Athlete view is being prepared.
          </p>
        )}

        {tab === "overview" && (
          <>
            <div className="stats">
              <article>
                <Users />
                <small>Athletes</small>
                <b>{athletes.length} / 20</b>
              </article>

              <article>
                <Clock3 />
                <small>Performance records</small>
                <b>{records.length}</b>
              </article>

              <article>
                <CalendarDays />
                <small>Pending requests</small>
                <b>
                  {
                    requests.filter(
                      item => item.status === "Pending"
                    ).length
                  }
                </b>
              </article>
            </div>

            <section className="panel">
              <h2>Welcome to Team TraJectory</h2>
              <p>
                Manage athlete profiles, track performance,
                and review attendance requests from one place.
              </p>
            </section>
          </>
        )}

        {tab === "athletes" && (
          <section className="panel">
            <div className="line">
              <div>
                <h2>Team Roster</h2>
                <p>{athletes.length} of 20 athletes</p>
              </div>

              {coach && (
                <button
                  onClick={openAddAthlete}
                  disabled={athletes.length >= 20}
                >
                  <Plus size={17} /> Add Athlete
                </button>
              )}
            </div>

            {showAthleteForm && (
              <form
                onSubmit={saveAthlete}
                className="athlete-form"
              >
                <div className="line">
                  <h2>
                    {editingId ? "Edit Athlete" : "New Athlete"}
                  </h2>

                  <button
                    type="button"
                    onClick={() => setShowAthleteForm(false)}
                  >
                    <X size={17} />
                  </button>
                </div>

                <label>
                  Full name *
                  <input
                    required
                    value={athleteForm.name}
                    onChange={e =>
                      setAthleteForm({
                        ...athleteForm,
                        name: e.target.value
                      })
                    }
                    placeholder="Athlete full name"
                  />
                </label>

                <label>
                  Birthday
                  <input
                    type="date"
                    value={athleteForm.birthDate}
                    onChange={e =>
                      setAthleteForm({
                        ...athleteForm,
                        birthDate: e.target.value
                      })
                    }
                  />
                </label>

                <label>
                  Gender
                  <select
                    value={athleteForm.gender}
                    onChange={e =>
                      setAthleteForm({
                        ...athleteForm,
                        gender: e.target.value
                      })
                    }
                  >
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </label>

                <label>
                  Age group
                  <select
                    value={athleteForm.ageGroup}
                    onChange={e =>
                      setAthleteForm({
                        ...athleteForm,
                        ageGroup: e.target.value
                      })
                    }
                  >
                    <option value="">Select age group</option>
                    <option value="U12">U12</option>
                    <option value="U14">U14</option>
                    <option value="U16">U16</option>
                    <option value="U18">U18</option>
                    <option value="Senior">Senior</option>
                  </select>
                </label>

                <h3>Choose Athlete Events</h3>
                <p>Select up to 3 different events.</p>

                {eventSelect("event1", "Event 1", true)}
                {eventSelect("event2", "Event 2")}
                {eventSelect("event3", "Event 3")}

                <button type="submit" disabled={savingAthlete}>
                  {savingAthlete ? "Saving..." : "Save Athlete"}
                </button>
              </form>
            )}

            {athletes.length === 0 ? (
              <p>
                No athlete profiles yet. Click Add Athlete to begin.
              </p>
            ) : (
              athletes.map(athlete => (
                <div className="line" key={athlete.id}>
                  <div>
                    <b>{athlete.name || "Unnamed athlete"}</b>

                    <p>
                      {athlete.ageGroup || "No age group"} ·{" "}
                      {getAthleteEvents(athlete).join(", ") ||
                        "No event"}
                    </p>

                    <small>
                      {athlete.gender || "—"} ·{" "}
                      {athlete.birthDate || "No birthday"}
                    </small>
                  </div>

                  {coach && (
                    <div>
                      <button
                        type="button"
                        onClick={() => openEditAthlete(athlete)}
                        title="Edit athlete"
                      >
                        <Pencil size={17} />
                      </button>

                      <button
                        type="button"
                        onClick={() => removeAthlete(athlete)}
                        title="Delete athlete"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {tab === "records" && (
          <section className="panel">
            <div className="line">
              <div>
                <h2>Performance Records</h2>
                <p>
                  Competition results and automatic personal bests
                </p>
              </div>

              {coach && (
                <button
                  onClick={openAddRecord}
                  disabled={athletes.length === 0}
                >
                  <Plus size={17} /> Add Record
                </button>
              )}
            </div>

            {showRecordForm && (
              <form
                onSubmit={saveRecord}
                className="athlete-form"
              >
                <div className="line">
                  <h2>New Performance Record</h2>

                  <button
                    type="button"
                    onClick={() => setShowRecordForm(false)}
                  >
                    <X size={17} />
                  </button>
                </div>

                <label>
                  Athlete *
                  <select
                    required
                    value={recordForm.athleteId}
                    onChange={e => {
                      const athlete = athletes.find(
                        a => a.id === e.target.value
                      );

                      const events = athlete
                        ? getAthleteEvents(athlete)
                        : [];

                      setRecordForm(previous => ({
                        ...previous,
                        athleteId: e.target.value,
                        event: events.includes(previous.event)
                          ? previous.event
                          : ""
                      }));
                    }}
                  >
                    <option value="">Select athlete</option>

                    {athletes.map(athlete => (
                      <option
                        key={athlete.id}
                        value={athlete.id}
                      >
                        {athlete.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Event *
                  <select
                    required
                    value={recordForm.event}
                    onChange={e =>
                      updateRecordField("event", e.target.value)
                    }
                    disabled={!recordForm.athleteId}
                  >
                    <option value="">Select event</option>

                    {(
                      athletes.find(
                        a => a.id === recordForm.athleteId
                      )
                        ? getAthleteEvents(
                            athletes.find(
                              a => a.id === recordForm.athleteId
                            )
                          )
                        : []
                    ).map(event => (
                      <option key={event} value={event}>
                        {event}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Competition name
                  <input
                    value={recordForm.competition}
                    onChange={e =>
                      updateRecordField(
                        "competition",
                        e.target.value
                      )
                    }
                    placeholder="e.g. Malolos City Meet"
                  />
                </label>

                <label>
                  Competition date *
                  <input
                    type="date"
                    required
                    value={recordForm.date}
                    onChange={e =>
                      updateRecordField("date", e.target.value)
                    }
                  />
                </label>

                <label>
                  Result *
                  <input
                    required
                    type="text"
                    inputMode="decimal"
                    value={recordForm.result}
                    onChange={e =>
                      updateRecordField("result", e.target.value)
                    }
                    placeholder={
                      runningEvents.includes(recordForm.event)
                        ? "e.g. 12.345 or 01:02.345"
                        : "e.g. 5.20 or 10.50"
                    }
                  />
                  <small>
                    {runningEvents.includes(recordForm.event)
                      ? "Running: SS.mmm or MM:SS.mmm. Example: 12.345 or 01:02.345."
                      : "Enter distance in meters. Example: 5.20 or 10.50."}
                  </small>
                </label>

                <label>
                  Timing type
                  <select
                    value={recordForm.timingType}
                    onChange={e =>
                      updateRecordField(
                        "timingType",
                        e.target.value
                      )
                    }
                  >
                    <option value="Electronic">
                      Electronic Time (FAT)
                    </option>
                    <option value="Hand Time">Hand Time</option>
                    <option value="Distance Measurement">
                      Distance Measurement
                    </option>
                  </select>
                </label>

                <p className="tiny">
                  Personal Best will be calculated automatically
                  when you save this record.
                </p>

                <button
                  type="submit"
                  disabled={savingRecord}
                >
                  {savingRecord
                    ? "Checking PB and saving..."
                    : "Save Performance Record"}
                </button>
              </form>
            )}

            <div style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              margin: "20px 0",
              alignItems: "end"
            }}>
              <label>
                Age Group
                <select
                  value={recordAgeFilter}
                  onChange={e =>
                    setRecordAgeFilter(e.target.value)
                  }
                >
                  <option value="All">All Age Groups</option>

                  {ageGroupOptions.map(age => (
                    <option key={age} value={age}>
                      {age}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Event
                <select
                  value={recordEventFilter}
                  onChange={e =>
                    setRecordEventFilter(e.target.value)
                  }
                >
                  <option value="All">All Events</option>

                  {eventOptions.map(event => (
                    <option key={event} value={event}>
                      {event}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => {
                  setRecordAgeFilter("All");
                  setRecordEventFilter("All");
                }}
              >
                Reset Filters
              </button>
            </div>

            <div style={{
              overflowX: "auto",
              width: "100%"
            }}>
              {filteredRecords.length === 0 ? (
                <p>
                  No performance records found for this selection.
                </p>
              ) : (
                <table style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  textAlign: "left",
                  minWidth: "850px"
                }}>
                  <thead>
                    <tr>
                      {[
                        "Athlete",
                        "Age Group",
                        "Event",
                        "Competition",
                        "Date",
                        "Time / Result",
                        "Timing",
                        "PB",
                        "Action"
                      ].map(heading => (
                        <th
                          key={heading}
                          style={{
                            padding: "12px",
                            borderBottom: "2px solid #ddd",
                            whiteSpace: "nowrap"
                          }}
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRecords.map(record => {
                      const athlete = athletes.find(
                        a => a.id === record.athleteId
                      );

                      return (
                        <tr key={record.id}>
                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            <b>
                              {record.athleteName ||
                                athlete?.name ||
                                "Athlete"}
                            </b>
                          </td>

                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            {record.ageGroup ||
                              athlete?.ageGroup ||
                              "—"}
                          </td>

                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            {record.event || "—"}
                          </td>

                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            {record.competition || "—"}
                          </td>

                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            {record.date || "—"}
                          </td>

                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            <b>
                              {record.result ||
                                record.time ||
                                "—"}
                            </b>
                          </td>

                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            {record.timingType || "—"}
                          </td>

                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            {record.personalBest ? (
                              <span>
                                <Trophy size={15} /> PB
                              </span>
                            ) : "—"}
                          </td>

                          <td style={{
                            padding: "12px",
                            borderBottom: "1px solid #ddd"
                          }}>
                            {coach && (
                              <button
                                type="button"
                                onClick={() =>
                                  removeRecord(record)
                                }
                                title="Delete record"
                              >
                                <Trash2 size={17} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <p>
              Showing {filteredRecords.length} of {records.length}
              {" "}performance records.
            </p>
          </section>
        )}

        {tab === "requests" && (
          <section className="panel">
            <h2>Absence Requests</h2>

            {requests.length === 0 ? (
              <p>No absence requests yet.</p>
            ) : (
              requests.map(request => (
                <p className="line" key={request.id}>
                  <b>{request.athleteName || "Athlete"}</b>
                  <span>{request.status || "Pending"}</span>
                </p>
              ))
            )}
          </section>
        )}
      </main>
    </div>
  );
}
