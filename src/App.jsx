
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
  query
} from "firebase/firestore";
import {
  Activity,
  CalendarDays,
  Clock3,
  LogOut,
  Users,
  ShieldCheck,
  AlertCircle
} from "lucide-react";
import { auth, db, firebaseReady } from "./firebase";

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

          setProfile(
            snapshot.exists() ? snapshot.data() : null
          );
        } catch (e) {
          setError("Profile error: " + e.message);
        }
      }
    });
  }, []);

  useEffect(() => {
    if (!user || profile?.role !== "coach" || !db) return;

    let active = true;

    async function loadTeamData() {
      try {
        const [athleteData, recordData, requestData] =
          await Promise.all([
            getDocs(query(collection(db, "athletes"), limit(20))),
            getDocs(query(collection(db, "performanceRecords"), limit(50))),
            getDocs(query(collection(db, "absenceRequests"), limit(50)))
          ]);

        if (!active) return;

        setAthletes(
          athleteData.docs.map((item) => ({
            id: item.id,
            ...item.data()
          }))
        );

        setRecords(
          recordData.docs.map((item) => ({
            id: item.id,
            ...item.data()
          }))
        );

        setRequests(
          requestData.docs.map((item) => ({
            id: item.id,
            ...item.data()
          }))
        );
      } catch (e) {
        if (active) {
          setError("Could not load team data: " + e.message);
        }
      }
    }

    loadTeamData();

    return () => {
      active = false;
    };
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
      console.error("LOGIN ERROR:", e);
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

  if (!firebaseReady) {
    return (
      <main className="center">
        <section className="card">
          <Activity />
          <h1>Firebase connection needed</h1>
          <p>
            Please check the Firebase configuration in GitHub Actions.
          </p>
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
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <label>
              Password
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>

            {error && (
              <p className="error">
                <AlertCircle size={16} /> {error}
              </p>
            )}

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
          <p>
            Your login is valid, but your team role has not
            been assigned correctly.
          </p>
          {error && <p className="error">{error}</p>}
          <button onClick={logout}>Sign out</button>
        </section>
      </main>
    );
  }

  const coach = profile.role === "coach";

  const titles = {
    overview: "Dashboard",
    athletes: "Athletes",
    records: "Performance records",
    requests: "Absence requests"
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
            Athlete view is being prepared. Your personal
            profile and records will appear here.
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
                    (item) => item.status === "Pending"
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
            <h2>Team roster</h2>

            {athletes.length === 0 ? (
              <p>No athlete profiles yet.</p>
            ) : (
              athletes.map((athlete) => (
                <p className="line" key={athlete.id}>
                  <b>{athlete.name || "Unnamed athlete"}</b>
                  <span>
                    {athlete.ageGroup || "—"} ·{" "}
                    {athlete.primaryEvent || "—"}
                  </span>
                </p>
              ))
            )}
          </section>
        )}

        {tab === "records" && (
          <section className="panel">
            <h2>Performance records</h2>

            {records.length === 0 ? (
              <p>No performance records yet.</p>
            ) : (
              records.map((record) => (
                <p className="line" key={record.id}>
                  <b>{record.athleteName || "Athlete"}</b>
                  <span>
                    {record.event || "Event"} ·{" "}
                    {record.time || "—"} ·{" "}
                    {record.timingType || "—"}
                  </span>
                </p>
              ))
            )}
          </section>
        )}

        {tab === "requests" && (
          <section className="panel">
            <h2>Absence requests</h2>

            {requests.length === 0 ? (
              <p>No absence requests yet.</p>
            ) : (
              requests.map((request) => (
                <p className="line" key={request.id}>
                  <b>
                    {request.athleteName || "Athlete"}
                  </b>
                  <span>
                    {request.status || "Pending"}
                  </span>
                </p>
              ))
            )}
          </section>
        )}
      </main>
    </div>
  );
}
