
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
  addDoc,
  updateDoc,
  deleteDoc,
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
  X
} from "lucide-react";
import { auth, db, firebaseReady } from "./firebase";

const eventOptions = [
  "100m",
  "200m",
  "400m",
  "800m",
  "1500m",
  "3000m",
  "Long Jump",
  "High Jump",
  "Triple Jump",
  "Shot Put",
  "Discus Throw",
  "Javelin Throw",
  "Multi-event"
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

  useEffect(() => {
    if (!auth || !db) return;

    return onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setProfile(null);
      setError("");

      if (currentUser) {
        try {
          const snapshot = await getDoc(
            doc(db, "users", currentUser.uid)
          );
          setProfile(snapshot.exists() ? snapshot.data() : null);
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

      setAthletes(a.docs.map(d => ({ id: d.id, ...d.data() })));
      setRecords(r.docs.map(d => ({ id: d.id, ...d.data() })));
      setRequests(q.docs.map(d => ({ id: d.id, ...d.data() })));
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
      await signInWithEmailAndPassword(auth, email.trim(), password);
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

  function openAddAthlete() {
    setEditingId(null);
    setAthleteForm(emptyAthlete);
    setShowAthleteForm(true);
    setError("");
  }

  function openEditAthlete(athlete) {
    const events = Array.isArray(athlete.events)
      ? athlete.events
      : [athlete.primaryEvent || ""];

    setEditingId(athlete.id);
    setAthleteForm({
      name: athlete.name || "",
      birthDate: athlete.birthDate || "",
      gender: athlete.gender || "",
      ageGroup: athlete.ageGroup || "",
      event1: events[0] || athlete.primaryEvent || "",
      event2: events[1] || "",
      event3: events[2] || ""
    });
    setShowAthleteForm(true);
    setError("");
  }

  function updateEvent(field, value) {
    setAthleteForm(previous => ({
      ...previous,
      [field]: value
    }));
  }

  async function saveAthlete(e) {
    e.preventDefault();

    if (profile?.role !== "coach") return;

    if (!athleteForm.name.trim()) {
      setError("Please enter the athlete's name.");
      return;
    }

    if (!athleteForm.event1) {
      setError("Please select Event 1.");
      return;
    }

    const selectedEvents = [
      athleteForm.event1,
      athleteForm.event2,
      athleteForm.event3
    ].filter(Boolean);

    if (new Set(selectedEvents).size !== selectedEvents.length) {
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
        events: selectedEvents,
        primaryEvent: athleteForm.event1,
        updatedAt: serverTimestamp()
      };

      if (editingId) {
        await updateDoc(doc(db, "athletes", editingId), data);
      } else {
        await addDoc(collection(db, "athletes"), {
          ...data,
          createdAt: serverTimestamp()
        });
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

    const confirmed = window.confirm(
      `Delete ${athlete.name}? This cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, "athletes", athlete.id));
      await loadTeamData();
      setError("");
    } catch (e) {
      setError("Could not delete athlete: " + e.message);
    }
  }

  function getAthleteEvents(athlete) {
    if (Array.isArray(athlete.events) && athlete.events.length > 0) {
      return athlete.events;
    }

    return athlete.primaryEvent ? [athlete.primaryEvent] : [];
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
                <small>Recent results</small>
                <b>{records.length}</b>
              </article>
              <article>
                <CalendarDays />
                <small>Pending requests</small>
                <b>
                  {requests.filter(
                    item => item.status === "Pending"
                  ).length}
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
              <form onSubmit={saveAthlete} className="athlete-form">
                <div className="line">
                  <h2>{editingId ? "Edit Athlete" : "New Athlete"}</h2>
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
                    onChange={e => setAthleteForm({
                      ...athleteForm,
                      name: e.target.value
                    })}
                    placeholder="Athlete full name"
                  />
                </label>

                <label>
                  Birthday
                  <input
                    type="date"
                    value={athleteForm.birthDate}
                    onChange={e => setAthleteForm({
                      ...athleteForm,
                      birthDate: e.target.value
                    })}
                  />
                </label>

                <label>
                  Gender
                  <select
                    value={athleteForm.gender}
                    onChange={e => setAthleteForm({
                      ...athleteForm,
                      gender: e.target.value
                    })}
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
                    onChange={e => setAthleteForm({
                      ...athleteForm,
                      ageGroup: e.target.value
                    })}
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
              <p>No athlete profiles yet. Click Add Athlete to begin.</p>
            ) : (
              athletes.map(athlete => (
                <div className="line" key={athlete.id}>
                  <div>
                    <b>{athlete.name || "Unnamed athlete"}</b>
                    <p>
                      {athlete.ageGroup || "No age group"} ·{" "}
                      {getAthleteEvents(athlete).join(", ") || "No event"}
                    </p>
                    <small>
                      {athlete.gender || "—"} · {athlete.birthDate || "No birthday"}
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
            <h2>Performance Records</h2>
            {records.length === 0 ? (
              <p>No performance records yet.</p>
            ) : (
              records.map(record => (
                <p className="line" key={record.id}>
                  <b>{record.athleteName || "Athlete"}</b>
                  <span>
                    {record.event || "Event"} · {record.time || "—"} ·{" "}
                    {record.timingType || "—"}
                  </span>
                </p>
              ))
            )}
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
