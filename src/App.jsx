import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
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
  setDoc,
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
  Trophy,
  Save,
  Copy,
  CheckCircle,
  UserPlus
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

const trainingPrograms = [
  "Endurance",
  "Speed Development",
  "Speed Endurance",
  "Acceleration",
  "Strength & Conditioning",
  "Agility",
  "Plyometrics",
  "Recovery / Active Recovery",
  "Technical Training",
  "Rest Day"
];

const emptyAthlete = {
  name: "",
  email: "",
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

const emptyTraining = {
  date: new Date().toLocaleDateString("en-CA"),
  time: "",
  location: "",
  program: "Endurance",
  workout: "",
  restInterval: "",
  warmup: "",
  cooldown: "",
  notes: ""
};

function parsePerformanceResult(value, event = "") {
  const cleaned = String(value || "").trim().replace(/,/g, "");
  if (!cleaned) return NaN;

  if (runningEvents.includes(event)) {
    if (cleaned.includes(":")) {
      const match = cleaned.match(/^(\d+):(\d{1,2})(?:\.(\d{1,3}))?$/);
      if (!match) return NaN;

      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const milliseconds = Number((match[3] || "0").padEnd(3, "0"));

      if (seconds >= 60) return NaN;
      return minutes * 60 + seconds + milliseconds / 1000;
    }

    const match = cleaned.match(/^(\d+)(?:\.(\d{1,3}))?$/);
    if (!match) return NaN;

    return Number(match[1]) +
      Number((match[2] || "0").padEnd(3, "0")) / 1000;
  }

  if (!/^(\d+)(?:\.(\d+))?\s*m?$/i.test(cleaned)) return NaN;

  return Number(cleaned.replace(/m$/i, "").trim());
}

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [registrationRequest, setRegistrationRequest] = useState(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [authMode, setAuthMode] = useState("login");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [athletes, setAthletes] = useState([]);
  const [records, setRecords] = useState([]);
  const [requests, setRequests] = useState([]);
  const [registrationRequests, setRegistrationRequests] = useState([]);
  const [trainingSessions, setTrainingSessions] = useState([]);
  const [workoutTemplates, setWorkoutTemplates] = useState([]);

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

  const [showTrainingForm, setShowTrainingForm] = useState(false);
  const [trainingForm, setTrainingForm] = useState(emptyTraining);
  const [editingTrainingId, setEditingTrainingId] = useState(null);
  const [savingTraining, setSavingTraining] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [selectedTrainingDate, setSelectedTrainingDate] = useState(
    new Date().toLocaleDateString("en-CA")
  );

  const [approvalSelections, setApprovalSelections] = useState({});

  // AUTHENTICATION AND ACCOUNT STATUS

  useEffect(() => {
    if (!auth || !db) return;

    return onAuthStateChanged(auth, async currentUser => {
      setUser(currentUser);
      setProfile(null);
      setRegistrationRequest(null);
      setError("");

      if (!currentUser) return;

      try {
        const profileSnapshot = await getDoc(
          doc(db, "users", currentUser.uid)
        );

        if (profileSnapshot.exists()) {
          setProfile(profileSnapshot.data());
          return;
        }

        const requestSnapshot = await getDoc(
          doc(db, "registrationRequests", currentUser.uid)
        );

        if (requestSnapshot.exists()) {
          setRegistrationRequest(requestSnapshot.data());
        }
      } catch (e) {
        setError("Account status error: " + e.message);
      }
    });
  }, []);

  async function refreshAccountStatus() {
    if (!user) return;

    setError("");

    try {
      const profileSnapshot = await getDoc(
        doc(db, "users", user.uid)
      );

      if (profileSnapshot.exists()) {
        setProfile(profileSnapshot.data());
        setRegistrationRequest(null);
        return;
      }

      const requestSnapshot = await getDoc(
        doc(db, "registrationRequests", user.uid)
      );

      setRegistrationRequest(
        requestSnapshot.exists() ? requestSnapshot.data() : null
      );
    } catch (e) {
      setError("Could not refresh account: " + e.message);
    }
  }

  async function login(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password
      );
    } catch (e) {
      setError(e.code || e.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  async function register(e) {
    e.preventDefault();
    setError("");

    const normalizedEmail = email.trim().toLowerCase();

    if (!fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }

    if (!normalizedEmail.endsWith("@gmail.com")) {
      setError("Please use a valid Gmail address.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const credential = await createUserWithEmailAndPassword(
        auth,
        normalizedEmail,
        password
      );

      const newUser = credential.user;

      await setDoc(
        doc(db, "registrationRequests", newUser.uid),
        {
          uid: newUser.uid,
          name: fullName.trim(),
          email: normalizedEmail,
          status: "pending",
          createdAt: serverTimestamp()
        }
      );

      setRegistrationRequest({
        uid: newUser.uid,
        name: fullName.trim(),
        email: normalizedEmail,
        status: "pending"
      });

      setPassword("");
      setConfirmPassword("");
      setError("");
    } catch (e) {
      setError(
        "Registration failed: " + (e.code || e.message)
      );
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    try {
      await signOut(auth);
      setPassword("");
      setConfirmPassword("");
      setProfile(null);
      setRegistrationRequest(null);
      setAuthMode("login");
    } catch (e) {
      setError(e.message);
    }
  }

  // LOAD TEAM DATA

  async function loadTeamData() {
    if (!db || !user || profile?.role !== "coach" && profile?.role !== "athlete") {
      return;
    }

    try {
      const [
        athleteSnapshot,
        recordSnapshot,
        absenceSnapshot,
        trainingSnapshot,
        templateSnapshot
      ] = await Promise.all([
        getDocs(query(collection(db, "athletes"), limit(20))),
        getDocs(query(collection(db, "performanceRecords"), limit(50))),
        getDocs(query(collection(db, "absenceRequests"), limit(50))),
        getDocs(query(collection(db, "trainingSessions"), limit(100))),
        getDocs(query(collection(db, "workoutTemplates"), limit(100)))
      ]);

      setAthletes(
        athleteSnapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      );

      setRecords(
        recordSnapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      );

      setRequests(
        absenceSnapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      );

      setTrainingSessions(
        trainingSnapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      );

      setWorkoutTemplates(
        templateSnapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      );

      if (profile.role === "coach") {
        const registrationSnapshot = await getDocs(
          collection(db, "registrationRequests")
        );

        setRegistrationRequests(
          registrationSnapshot.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(r => r.status === "pending")
        );
      }
    } catch (e) {
      setError("Could not load team data: " + e.message);
    }
  }

  useEffect(() => {
    if (user && profile) {
      loadTeamData();
    }
  }, [user, profile]);

  // ATHLETE FUNCTIONS

  function getAthleteEvents(athlete) {
    if (Array.isArray(athlete.events) && athlete.events.length) {
      return athlete.events;
    }
    return athlete.primaryEvent ? [athlete.primaryEvent] : [];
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
      email: athlete.email || "",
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
        email: athleteForm.email.trim().toLowerCase(),
        birthDate: athleteForm.birthDate,
        gender: athleteForm.gender,
        ageGroup: athleteForm.ageGroup,
        events,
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

    if (!window.confirm(`Delete ${athlete.name}? This cannot be undone.`)) {
      return;
    }

    try {
      await deleteDoc(doc(db, "athletes", athlete.id));
      await loadTeamData();
      setError("");
    } catch (e) {
      setError("Could not delete athlete: " + e.message);
    }
  }

  function updateEvent(field, value) {
    setAthleteForm(previous => ({ ...previous, [field]: value }));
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
                event !== currentValue && otherValues.includes(event)
              }
            >
              {event}
            </option>
          ))}
        </select>
      </label>
    );
  }

  // REGISTRATION APPROVAL

  async function approveRegistration(request) {
    if (profile?.role !== "coach") return;

    const athleteId = approvalSelections[request.uid];

    if (!athleteId) {
      setError("Please select the correct athlete profile first.");
      return;
    }

    const athlete = athletes.find(a => a.id === athleteId);

    if (!athlete) {
      setError("Athlete profile not found. Refresh the team data.");
      return;
    }

    if (athlete.accountUid && athlete.accountUid !== request.uid) {
      setError("This athlete profile is already linked to another account.");
      return;
    }

    if (athletes.length > 20) {
      setError("Maximum team size reached.");
      return;
    }

    const confirmed = window.confirm(
      `Approve ${request.name} and link the account to ${athlete.name}?`
    );

    if (!confirmed) return;

    setError("");

    try {
      const batch = writeBatch(db);

      batch.set(
        doc(db, "users", request.uid),
        {
          role: "athlete",
          name: athlete.name,
          email: request.email,
          athleteId: athlete.id,
          approved: true,
          createdAt: serverTimestamp()
        }
      );

      batch.update(
        doc(db, "athletes", athlete.id),
        {
          accountUid: request.uid,
          accountEmail: request.email,
          updatedAt: serverTimestamp()
        }
      );

      batch.update(
        doc(db, "registrationRequests", request.uid),
        {
          status: "approved",
          reviewedAt: serverTimestamp(),
          reviewedBy: user.uid
        }
      );

      await batch.commit();

      setApprovalSelections(previous => {
        const next = { ...previous };
        delete next[request.uid];
        return next;
      });

      alert(`${request.name} has been approved and linked successfully.`);
      await loadTeamData();
    } catch (e) {
      setError("Could not approve registration: " + e.message);
    }
  }

  async function rejectRegistration(request) {
    if (profile?.role !== "coach") return;

    if (!window.confirm(`Reject registration from ${request.name}?`)) {
      return;
    }

    setError("");

    try {
      await updateDoc(
        doc(db, "registrationRequests", request.uid),
        {
          status: "rejected",
          reviewedAt: serverTimestamp(),
          reviewedBy: user.uid
        }
      );

      await loadTeamData();
      alert("Registration rejected.");
    } catch (e) {
      setError("Could not reject registration: " + e.message);
    }
  }

  // PERFORMANCE RECORDS

  function openAddRecord() {
    setRecordForm(emptyRecord);
    setShowRecordForm(true);
    setError("");
  }

  function updateRecordField(field, value) {
    setRecordForm(previous => ({ ...previous, [field]: value }));
  }

  async function saveRecord(e) {
    e.preventDefault();
    if (profile?.role !== "coach") return;

    const athlete = athletes.find(a => a.id === recordForm.athleteId);

    if (!athlete) {
      setError("Please select an athlete.");
      return;
    }

    if (!recordForm.event || !recordForm.date || !recordForm.result.trim()) {
      setError("Please complete the event, date, and result.");
      return;
    }

    if (!getAthleteEvents(athlete).includes(recordForm.event)) {
      setError("Please select one of the athlete's registered events.");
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
      const previousSnapshot = await getDocs(
        query(
          collection(db, "performanceRecords"),
          where("athleteId", "==", athlete.id)
        )
      );

      const comparableRecords = previousSnapshot.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(record => {
          const oldTimingType = record.timingType || "Electronic";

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

      const lowerIsBetter = runningEvents.includes(recordForm.event);
      let currentBest = null;

      comparableRecords.forEach(record => {
        if (currentBest === null) {
          currentBest = record.numericResult;
        } else if (
          (lowerIsBetter && record.numericResult < currentBest) ||
          (!lowerIsBetter && record.numericResult > currentBest)
        ) {
          currentBest = record.numericResult;
        }
      });

      const isNewPersonalBest =
        currentBest === null ||
        (lowerIsBetter
          ? newValue < currentBest
          : newValue > currentBest);

      const batch = writeBatch(db);
      const newRecordRef = doc(collection(db, "performanceRecords"));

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
              { personalBest: false }
            );
          });
      }

      await batch.commit();

      setShowRecordForm(false);
      setRecordForm(emptyRecord);
      await loadTeamData();

      alert(
        isNewPersonalBest
          ? "New Personal Best! Congratulations!"
          : "Performance record saved successfully."
      );
    } catch (e) {
      setError("Could not save performance record: " + e.message);
    } finally {
      setSavingRecord(false);
    }
  }

  async function removeRecord(record) {
    if (profile?.role !== "coach") return;
    if (!window.confirm("Delete this performance record?")) return;

    try {
      await deleteDoc(doc(db, "performanceRecords", record.id));
      await loadTeamData();
      setError("");
    } catch (e) {
      setError("Could not delete record: " + e.message);
    }
  }

  // TRAINING CALENDAR

  function openAddTraining() {
    setEditingTrainingId(null);
    setTrainingForm({
      ...emptyTraining,
      date: selectedTrainingDate
    });
    setShowTrainingForm(true);
    setError("");
  }

  function openEditTraining(training) {
    setEditingTrainingId(training.id);

    setTrainingForm({
      date: training.date || "",
      time: training.time || "",
      location: training.location || "",
      program: training.program || "Endurance",
      workout: training.workout || "",
      restInterval: training.restInterval || "",
      warmup: training.warmup || "",
      cooldown: training.cooldown || "",
      notes: training.notes || ""
    });

    setShowTrainingForm(true);
    setError("");
  }

  function updateTrainingField(field, value) {
    setTrainingForm(previous => ({ ...previous, [field]: value }));
  }

  async function saveTraining(e) {
    e.preventDefault();
    if (profile?.role !== "coach") return;

    if (!trainingForm.date || !trainingForm.program) {
      setError("Please select a training date and program.");
      return;
    }

    setSavingTraining(true);
    setError("");

    try {
      const data = {
        date: trainingForm.date,
        time: trainingForm.time,
        location: trainingForm.location.trim(),
        program: trainingForm.program,
        workout: trainingForm.workout.trim(),
        restInterval: trainingForm.restInterval.trim(),
        warmup: trainingForm.warmup.trim(),
        cooldown: trainingForm.cooldown.trim(),
        notes: trainingForm.notes.trim(),
        updatedAt: serverTimestamp()
      };

      if (editingTrainingId) {
        await updateDoc(
          doc(db, "trainingSessions", editingTrainingId),
          data
        );
      } else {
        await addDoc(collection(db, "trainingSessions"), {
          ...data,
          createdAt: serverTimestamp(),
          createdBy: user.uid
        });
      }

      setShowTrainingForm(false);
      setEditingTrainingId(null);
      setTrainingForm(emptyTraining);
      await loadTeamData();
    } catch (e) {
      setError("Could not save training: " + e.message);
    } finally {
      setSavingTraining(false);
    }
  }

  async function removeTraining(training) {
    if (profile?.role !== "coach") return;
    if (!window.confirm("Delete this training schedule?")) return;

    try {
      await deleteDoc(doc(db, "trainingSessions", training.id));
      await loadTeamData();
      setError("");
    } catch (e) {
      setError("Could not delete training: " + e.message);
    }
  }

  async function saveAsTemplate() {
    if (profile?.role !== "coach") return;

    if (!trainingForm.program || !trainingForm.workout.trim()) {
      setError("Please select a program and enter a workout first.");
      return;
    }

    setSavingTemplate(true);
    setError("");

    try {
      await addDoc(collection(db, "workoutTemplates"), {
        name: `${trainingForm.program} - ${trainingForm.workout.trim()}`,
        program: trainingForm.program,
        workout: trainingForm.workout.trim(),
        restInterval: trainingForm.restInterval.trim(),
        warmup: trainingForm.warmup.trim(),
        cooldown: trainingForm.cooldown.trim(),
        notes: trainingForm.notes.trim(),
        createdAt: serverTimestamp(),
        createdBy: user.uid
      });

      await loadTeamData();
      alert("Workout template saved!");
    } catch (e) {
      setError("Could not save template: " + e.message);
    } finally {
      setSavingTemplate(false);
    }
  }

  function useTemplate(template) {
    setTrainingForm(previous => ({
      ...previous,
      program: template.program || "Endurance",
      workout: template.workout || "",
      restInterval: template.restInterval || "",
      warmup: template.warmup || "",
      cooldown: template.cooldown || "",
      notes: template.notes || previous.notes
    }));

    setError("");
  }

  async function removeTemplate(template) {
    if (profile?.role !== "coach") return;
    if (!window.confirm("Delete this workout template?")) return;

    try {
      await deleteDoc(doc(db, "workoutTemplates", template.id));
      await loadTeamData();
    } catch (e) {
      setError("Could not delete template: " + e.message);
    }
  }

  // BASIC SCREENS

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

  // LOGIN AND SIGN UP

  if (!user) {
    return (
      <main className="center">
        <section className="card">
          <div className="brand">
            <Activity /> TEAM <b>TraJectory</b>
          </div>

          <small>GRASSROOTS TRACK & FIELD</small>

          {authMode === "login" ? (
            <>
              <h1>Welcome back</h1>
              <p>Sign in to your team account.</p>

              <form onSubmit={login}>
                <label>
                  Gmail Address
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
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
                Don't have an account yet?
              </p>

              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setError("");
                }}
              >
                <UserPlus size={17} /> Create Athlete Account
              </button>
            </>
          ) : (
            <>
              <h1>Create Athlete Account</h1>
              <p>Register using your own Gmail address.</p>

              <form onSubmit={register}>
                <label>
                  Full Name *
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Your complete name"
                  />
                </label>

                <label>
                  Gmail Address *
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                  />
                </label>

                <label>
                  Password *
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                  />
                </label>

                <label>
                  Confirm Password *
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Enter password again"
                  />
                </label>

                {error && <p className="error">{error}</p>}

                <button disabled={loading}>
                  {loading ? "Creating account..." : "Submit Registration"}
                </button>
              </form>

              <p className="tiny">
                Your account will need Coach approval before you can access
                the team dashboard.
              </p>

              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setError("");
                }}
              >
                Back to Sign In
              </button>
            </>
          )}
        </section>
      </main>
    );
  }

  // PENDING / REJECTED / UNAPPROVED ACCOUNT

  if (!profile) {
    const rejected = registrationRequest?.status === "rejected";
    const pending = registrationRequest?.status === "pending";

    return (
      <main className="center">
        <section className="card">
          <ShieldCheck />

          {pending ? (
            <>
              <h1>Pending Coach Approval</h1>
              <p>
                Your registration has been submitted successfully.
              </p>
              <p>
                <b>Name:</b> {registrationRequest.name}
              </p>
              <p>
                <b>Gmail:</b> {registrationRequest.email}
              </p>
              <p className="notice">
                Please wait for Coach to review and approve your account.
              </p>
            </>
          ) : rejected ? (
            <>
              <AlertCircle />
              <h1>Registration Not Approved</h1>
              <p>
                Your registration was not approved. Please contact your Coach
                for assistance.
              </p>
            </>
          ) : (
            <>
              <h1>Account Setup Pending</h1>
              <p>
                Your account does not have an approved team profile yet.
              </p>
            </>
          )}

          {error && <p className="error">{error}</p>}

          <button type="button" onClick={refreshAccountStatus}>
            <Activity size={17} /> Check Approval Status
          </button>

          <button type="button" onClick={logout}>
            <LogOut size={17} /> Sign Out
          </button>
        </section>
      </main>
    );
  }

  if (profile.role === "athlete" && profile.approved !== true) {
    return (
      <main className="center">
        <section className="card">
          <ShieldCheck />
          <h1>Account Not Approved</h1>
          <p>Please contact your Coach.</p>
          <button onClick={logout}>Sign Out</button>
        </section>
      </main>
    );
  }

  const coach = profile.role === "coach";

  const titles = {
    overview: "Dashboard",
    athletes: "Athlete Management",
    records: "Performance Records",
    training: "Training Calendar",
    requests: "Absence Requests",
    approvals: "Athlete Registrations"
  };

  const ageGroupOptions = [
    ...new Set([
      ...athletes.map(a => a.ageGroup),
      ...records.map(r => r.ageGroup)
    ].filter(Boolean))
  ].sort();

  const filteredRecords = [...records]
    .filter(record => {
      const athlete = athletes.find(a => a.id === record.athleteId);
      const ageGroup = record.ageGroup || athlete?.ageGroup || "";

      const matchesAge =
        recordAgeFilter === "All" || ageGroup === recordAgeFilter;

      const matchesEvent =
        recordEventFilter === "All" || record.event === recordEventFilter;

      return matchesAge && matchesEvent;
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  const sortedTrainings = [...trainingSessions].sort(
    (a, b) =>
      (a.date || "").localeCompare(b.date || "") ||
      (a.time || "").localeCompare(b.time || "")
  );

  const todaysTrainings = sortedTrainings.filter(
    training => training.date === new Date().toLocaleDateString("en-CA")
  );

  const selectedDateTrainings = sortedTrainings.filter(
    training => training.date === selectedTrainingDate
  );

  // MAIN APP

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
            ["training", "Training Calendar", CalendarDays],
            ["requests", "Absence requests", CalendarDays],
            ...(coach
              ? [["approvals", "Athlete Registrations", UserPlus]]
              : [])
          ].map(([id, label, Icon]) => (
            <button
              className={tab === id ? "active" : ""}
              onClick={() => setTab(id)}
              key={id}
            >
              <Icon size={18} />
              {label}
              {id === "approvals" && registrationRequests.length > 0 && (
                <b>{registrationRequests.length}</b>
              )}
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
            <h1>{titles[tab] || "Dashboard"}</h1>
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
            Welcome to Team TraJectory Grassroots!
          </p>
        )}

        {/* OVERVIEW */}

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
                <small>Pending absence requests</small>
                <b>
                  {requests.filter(
                    item =>
                      String(item.status || "").toLowerCase() === "pending"
                  ).length}
                </b>
              </article>

              {coach && (
                <article>
                  <UserPlus />
                  <small>Pending registrations</small>
                  <b>{registrationRequests.length}</b>
                </article>
              )}
            </div>

            <section className="panel">
              <h2>Welcome to Team TraJectory</h2>
              <p>
                Manage athlete profiles, track performance,
                and review attendance requests from one place.
              </p>

              {coach && (
                <button onClick={() => setTab("approvals")}>
                  <UserPlus size={17} /> Review Athlete Registrations
                  {registrationRequests.length > 0 &&
                    ` (${registrationRequests.length})`}
                </button>
              )}
            </section>

            <section className="panel">
              <div className="line">
                <div>
                  <h2>Today's Training</h2>
                  <p>{new Date().toLocaleDateString()}</p>
                </div>

                {coach && (
                  <button
                    onClick={() => {
                      setSelectedTrainingDate(
                        new Date().toLocaleDateString("en-CA")
                      );
                      openAddTraining();
                      setTab("training");
                    }}
                  >
                    <Plus size={17} /> Add Training
                  </button>
                )}
              </div>

              {todaysTrainings.length === 0 ? (
                <p>No training scheduled for today.</p>
              ) : (
                todaysTrainings.map(training => (
                  <div className="panel" key={training.id}>
                    <h2>{training.program}</h2>
                    <h3>{training.workout || "No workout details"}</h3>
                    <p>
                      {training.time || "Time not set"} ·{" "}
                      {training.location || "Location not set"}
                    </p>
                    {training.restInterval && (
                      <p>Rest Interval: {training.restInterval}</p>
                    )}
                    {training.notes && <p>{training.notes}</p>}
                  </div>
                ))
              )}
            </section>
          </>
        )}

        {/* ATHLETE REGISTRATIONS */}

        {tab === "approvals" && coach && (
          <section className="panel">
            <div className="line">
              <div>
                <h2>Pending Athlete Registrations</h2>
                <p>
                  Review the name and Gmail, then select the correct
                  athlete profile before approving.
                </p>
              </div>

              <button type="button" onClick={loadTeamData}>
                Refresh
              </button>
            </div>

            {registrationRequests.length === 0 ? (
              <p>No pending registrations.</p>
            ) : (
              registrationRequests.map(request => (
                <div className="panel" key={request.uid}>
                  <h3>{request.name}</h3>
                  <p>{request.email}</p>
                  <p>
                    <span className="notice">Pending Approval</span>
                  </p>

                  <label>
                    Select matching athlete profile *
                    <select
                      value={approvalSelections[request.uid] || ""}
                      onChange={e =>
                        setApprovalSelections(previous => ({
                          ...previous,
                          [request.uid]: e.target.value
                        }))
                      }
                    >
                      <option value="">Choose athlete profile</option>

                      {athletes.map(athlete => (
                        <option
                          key={athlete.id}
                          value={athlete.id}
                          disabled={
                            Boolean(athlete.accountUid) &&
                            athlete.accountUid !== request.uid
                          }
                        >
                          {athlete.name}
                          {athlete.accountUid ? " (Already linked)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="line">
                    <button
                      type="button"
                      onClick={() => approveRegistration(request)}
                    >
                      <CheckCircle size={17} /> Approve
                    </button>

                    <button
                      type="button"
                      onClick={() => rejectRegistration(request)}
                    >
                      <X size={17} /> Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* ATHLETES */}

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

            {showAthleteForm && coach && (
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
                  Gmail Address
                  <input
                    type="email"
                    value={athleteForm.email}
                    onChange={e =>
                      setAthleteForm({
                        ...athleteForm,
                        email: e.target.value
                      })
                    }
                    placeholder="Optional Gmail address"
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
                      {athlete.gender || "—"} ·{" "}
                      {athlete.birthDate || "No birthday"}
                    </small>

                    {athlete.email && (
                      <small>Gmail: {athlete.email}</small>
                    )}

                    {athlete.accountUid && (
                      <small>
                        <CheckCircle size={13} /> Account linked
                      </small>
                    )}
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

        {/* PERFORMANCE RECORDS */}

        {tab === "records" && (
          <section className="panel">
            <div className="line">
              <div>
                <h2>Performance Records</h2>
                <p>Competition results and automatic personal bests</p>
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

            {showRecordForm && coach && (
              <form onSubmit={saveRecord} className="athlete-form">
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
                      <option key={athlete.id} value={athlete.id}>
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

                    {(athletes.find(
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
                      updateRecordField("competition", e.target.value)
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
                      ? "Running: SS.mmm or MM:SS.mmm."
                      : "Enter distance in meters."}
                  </small>
                </label>

                <label>
                  Timing type
                  <select
                    value={recordForm.timingType}
                    onChange={e =>
                      updateRecordField("timingType", e.target.value)
                    }
                  >
                    <option value="Electronic">Electronic Time (FAT)</option>
                    <option value="Hand Time">Hand Time</option>
                    <option value="Distance Measurement">
                      Distance Measurement
                    </option>
                  </select>
                </label>

                <p className="tiny">
                  Personal Best will be calculated automatically when you save.
                </p>

                <button type="submit" disabled={savingRecord}>
                  {savingRecord
                    ? "Checking PB and saving..."
                    : "Save Performance Record"}
                </button>
              </form>
            )}

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "12px",
                margin: "20px 0",
                alignItems: "end"
              }}
            >
              <label>
                Age Group
                <select
                  value={recordAgeFilter}
                  onChange={e => setRecordAgeFilter(e.target.value)}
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
                  onChange={e => setRecordEventFilter(e.target.value)}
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

            <div style={{ overflowX: "auto", width: "100%" }}>
              {filteredRecords.length === 0 ? (
                <p>No performance records found for this selection.</p>
              ) : (
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    textAlign: "left",
                    minWidth: "850px"
                  }}
                >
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
                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            <b>
                              {record.athleteName ||
                                athlete?.name ||
                                "Athlete"}
                            </b>
                          </td>

                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            {record.ageGroup || athlete?.ageGroup || "—"}
                          </td>

                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            {record.event || "—"}
                          </td>

                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            {record.competition || "—"}
                          </td>

                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            {record.date || "—"}
                          </td>

                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            <b>{record.result || record.time || "—"}</b>
                          </td>

                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            {record.timingType || "—"}
                          </td>

                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            {record.personalBest ? (
                              <span>
                                <Trophy size={15} /> PB
                              </span>
                            ) : "—"}
                          </td>

                          <td style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>
                            {coach && (
                              <button
                                type="button"
                                onClick={() => removeRecord(record)}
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
              Showing {filteredRecords.length} of {records.length} performance
              records.
            </p>
          </section>
        )}

        {/* TRAINING CALENDAR */}

        {tab === "training" && (
          <section className="panel">
            <div className="line">
              <div>
                <h2>Training Calendar</h2>
                <p>Manage daily training programs and workouts.</p>
              </div>

              {coach && (
                <button onClick={openAddTraining}>
                  <Plus size={17} /> Add Training
                </button>
              )}
            </div>

            <label>
              Select Training Date
              <input
                type="date"
                value={selectedTrainingDate}
                onChange={e => setSelectedTrainingDate(e.target.value)}
              />
            </label>

            {showTrainingForm && coach && (
              <form onSubmit={saveTraining} className="athlete-form">
                <div className="line">
                  <h2>
                    {editingTrainingId ? "Edit Training" : "Create Training"}
                  </h2>

                  <button
                    type="button"
                    onClick={() => {
                      setShowTrainingForm(false);
                      setEditingTrainingId(null);
                    }}
                  >
                    <X size={17} />
                  </button>
                </div>

                <label>
                  Training Date *
                  <input
                    type="date"
                    required
                    value={trainingForm.date}
                    onChange={e =>
                      updateTrainingField("date", e.target.value)
                    }
                  />
                </label>

                <label>
                  Training Time
                  <input
                    type="time"
                    value={trainingForm.time}
                    onChange={e =>
                      updateTrainingField("time", e.target.value)
                    }
                  />
                </label>

                <label>
                  Location
                  <input
                    value={trainingForm.location}
                    onChange={e =>
                      updateTrainingField("location", e.target.value)
                    }
                    placeholder="Training venue"
                  />
                </label>

                <label>
                  Select Training Program *
                  <select
                    required
                    value={trainingForm.program}
                    onChange={e =>
                      updateTrainingField("program", e.target.value)
                    }
                  >
                    {trainingPrograms.map(program => (
                      <option key={program} value={program}>
                        {program}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Workout Details
                  <textarea
                    rows="3"
                    value={trainingForm.workout}
                    onChange={e =>
                      updateTrainingField("workout", e.target.value)
                    }
                    placeholder="Example: 1km x 5"
                  />
                </label>

                <label>
                  Rest Interval
                  <input
                    value={trainingForm.restInterval}
                    onChange={e =>
                      updateTrainingField("restInterval", e.target.value)
                    }
                    placeholder="Example: 2 minutes"
                  />
                </label>

                <label>
                  Warm-up
                  <textarea
                    rows="2"
                    value={trainingForm.warmup}
                    onChange={e =>
                      updateTrainingField("warmup", e.target.value)
                    }
                    placeholder="Example: 10 minutes easy jog and drills"
                  />
                </label>

                <label>
                  Cool-down
                  <textarea
                    rows="2"
                    value={trainingForm.cooldown}
                    onChange={e =>
                      updateTrainingField("cooldown", e.target.value)
                    }
                    placeholder="Example: 10 minutes easy jog and stretching"
                  />
                </label>

                <label>
                  Coach's Notes
                  <textarea
                    rows="3"
                    value={trainingForm.notes}
                    onChange={e =>
                      updateTrainingField("notes", e.target.value)
                    }
                    placeholder="Instructions for athletes"
                  />
                </label>

                <button type="submit" disabled={savingTraining}>
                  <Save size={17} />
                  {savingTraining ? "Saving..." : "Save Training"}
                </button>

                <button
                  type="button"
                  onClick={saveAsTemplate}
                  disabled={savingTemplate}
                >
                  <Copy size={17} />
                  {savingTemplate
                    ? "Saving Template..."
                    : "Save as Workout Template"}
                </button>
              </form>
            )}

            <div className="panel">
              <h2>Workout Templates</h2>
              <p>Reuse a saved workout when creating a training schedule.</p>

              {workoutTemplates.length === 0 ? (
                <p>No saved templates yet.</p>
              ) : (
                workoutTemplates.map(template => (
                  <div className="line" key={template.id}>
                    <div>
                      <b>{template.name || template.program}</b>
                      <p>{template.workout}</p>
                      <small>{template.program}</small>
                    </div>

                    {coach && (
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            if (!showTrainingForm) {
                              setEditingTrainingId(null);
                              setTrainingForm({
                                ...emptyTraining,
                                date: selectedTrainingDate
                              });
                              setShowTrainingForm(true);
                            }

                            useTemplate(template);
                          }}
                          title="Use template"
                        >
                          <Copy size={17} />
                        </button>

                        <button
                          type="button"
                          onClick={() => removeTemplate(template)}
                          title="Delete template"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="panel">
              <h2>Training on {selectedTrainingDate}</h2>

              {selectedDateTrainings.length === 0 ? (
                <p>No training scheduled for this date.</p>
              ) : (
                selectedDateTrainings.map(training => (
                  <article className="panel" key={training.id}>
                    <div className="line">
                      <div>
                        <h2>{training.program}</h2>
                        <p>
                          <Clock3 size={15} />{" "}
                          {training.time || "Time not set"}
                        </p>
                      </div>

                      {coach && (
                        <div>
                          <button
                            type="button"
                            onClick={() => openEditTraining(training)}
                            title="Edit training"
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            type="button"
                            onClick={() => removeTraining(training)}
                            title="Delete training"
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      )}
                    </div>

                    <h3>
                      {training.workout || "Workout details not added"}
                    </h3>

                    <p>
                      Location: {training.location || "Not specified"}
                    </p>

                    {training.restInterval && (
                      <p>Rest Interval: {training.restInterval}</p>
                    )}

                    {training.warmup && (
                      <p>Warm-up: {training.warmup}</p>
                    )}

                    {training.cooldown && (
                      <p>Cool-down: {training.cooldown}</p>
                    )}

                    {training.notes && (
                      <p>Coach's Notes: {training.notes}</p>
                    )}
                  </article>
                ))
              )}
            </div>

            <div className="panel">
              <h2>All Scheduled Trainings</h2>

              {sortedTrainings.length === 0 ? (
                <p>No training schedules yet.</p>
              ) : (
                sortedTrainings.map(training => (
                  <div className="line" key={training.id}>
                    <div>
                      <b>{training.date} · {training.program}</b>
                      <p>{training.workout || "No workout details"}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTrainingDate(training.date)
                      }
                    >
                      View
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* ABSENCE REQUESTS */}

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
