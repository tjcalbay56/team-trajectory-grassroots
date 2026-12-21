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
  "High Jump",
  "Long Jump",
  "Triple Jump",
  "Shot Put",
  "Discus Throw",
  "Javelin Throw"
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

    try
