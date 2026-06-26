import React, { useState, useEffect } from 'react';
import { 
  Check, Timer, RotateCcw, Dumbbell, ChevronRight, 
  Plus, Play, History, Save, X, Activity 
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, onSnapshot, deleteDoc } from 'firebase/firestore';

// --- Firebase Initialization ---
let app, auth, db;
try {
  const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.error("Firebase init error:", e);
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard'); // dashboard, builder, active
  const [templates, setTemplates] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  // Active Workout State
  const [activeTemplate, setActiveTemplate] = useState(null);
  const [completedSets, setCompletedSets] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [isTimerActive, setIsTimerActive] = useState(false);
  
  // Builder State
  const [newTemplate, setNewTemplate] = useState({ name: '', exercises: [] });

  // --- Auth & Data Fetching ---
  useEffect(() => {
    if (!auth) return;
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth error:", err);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !db) return;

    // Fetch Templates
    const templatesRef = collection(db, 'artifacts', appId, 'users', user.uid, 'templates');
    const unsubTemplates = onSnapshot(templatesRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTemplates(data);
      setLoading(false);
    }, (error) => console.error(error));

    // Fetch History
    const historyRef = collection(db, 'artifacts', appId, 'users', user.uid, 'history');
    const unsubHistory = onSnapshot(historyRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Sort in JS (Rule 2: No complex queries)
      data.sort((a, b) => b.timestamp - a.timestamp);
      setHistory(data);
    }, (error) => console.error(error));

    return () => {
      unsubTemplates();
      unsubHistory();
    };
  }, [user]);

  // --- Timer Logic ---
  useEffect(() => {
    let interval;
    if (isTimerActive && timeLeft > 0) {
      interval = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
    } else if (timeLeft === 0) {
      setIsTimerActive(false);
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isTimerActive, timeLeft]);

  // --- Actions ---
  const saveTemplate = async () => {
    if (!newTemplate.name || newTemplate.exercises.length === 0) return;
    const docRef = doc(collection(db, 'artifacts', appId, 'users', user.uid, 'templates'));
    await setDoc(docRef, { ...newTemplate, createdAt: Date.now() });
    setView('dashboard');
    setNewTemplate({ name: '', exercises: [] });
  };

  const deleteTemplate = async (templateId) => {
    const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'templates', templateId);
    await deleteDoc(docRef);
  };

  const finishWorkout = async () => {
    if (!activeTemplate) return;
    const docRef = doc(collection(db, 'artifacts', appId, 'users', user.uid, 'history'));
    await setDoc(docRef, {
      templateId: activeTemplate.id,
      templateName: activeTemplate.name,
      timestamp: Date.now(),
      completedSetsCount: Object.keys(completedSets).filter(k => completedSets[k]).length,
      totalSets: activeTemplate.exercises.reduce((acc, ex) => acc + parseInt(ex.sets), 0)
    });
    
    setCompletedSets({});
    setTimeLeft(0);
    setIsTimerActive(false);
    setActiveTemplate(null);
    setView('dashboard');
  };

  const toggleSet = (setId, restTime) => {
    const isCompleted = !completedSets[setId];
    setCompletedSets(prev => ({ ...prev, [setId]: isCompleted }));
    
    if (isCompleted && restTime > 0) {
      setTimeLeft(parseInt(restTime));
      setIsTimerActive(true);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // --- Views ---
  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">טוען נתונים...</div>;
  }

  const renderDashboard = () => (
    <div className="p-4 pb-24 space-y-6 animate-in fade-in">
      <div className="flex justify-between items-center bg-slate-900 p-6 rounded-3xl text-white shadow-lg">
        <div>
          <h2 className="text-2xl font-black mb-1">האימונים שלי</h2>
          <p className="text-slate-400 text-sm">בחר אימון להתחלה או צור חדש</p>
        </div>
        <Dumbbell className="w-10 h-10 text-blue-500" />
      </div>

      <div className="space-y-4">
        {templates.map(template => (
          <div key={template.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-lg text-slate-800">{template.name}</h3>
              <p className="text-sm text-gray-500">{template.exercises.length} תרגילים</p>
            </div>
            <div className="flex gap-2">
              <button 
                onClick={() => { setActiveTemplate(template); setView('active'); }}
                className="bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-xl transition-colors shadow-md"
              >
                <Play className="w-5 h-5 fill-current" />
              </button>
              <button 
                onClick={() => deleteTemplate(template.id)}
                className="bg-red-50 text-red-500 p-3 rounded-xl hover:bg-red-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        ))}
        
        {templates.length === 0 && (
          <div className="text-center p-8 bg-gray-100 border-2 border-dashed border-gray-300 rounded-3xl text-gray-500">
            אין לך אימונים עדיין. לחץ על הכפתור למטה כדי ליצור אימון חדש.
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="mt-8">
          <h3 className="font-bold text-xl mb-4 flex items-center gap-2 text-slate-800">
            <History className="w-5 h-5" /> היסטוריה אחרונה
          </h3>
          <div className="space-y-3">
            {history.slice(0, 5).map(item => (
              <div key={item.id} className="bg-white p-4 rounded-xl border border-gray-100 flex justify-between items-center text-sm">
                <div>
                  <span className="font-bold text-slate-800 block">{item.templateName}</span>
                  <span className="text-gray-500">{new Date(item.timestamp).toLocaleDateString('he-IL')}</span>
                </div>
                <div className="bg-blue-50 text-blue-700 px-3 py-1 rounded-lg font-bold">
                  {item.completedSetsCount} / {item.totalSets} סטים
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <button 
        onClick={() => setView('builder')}
        className="fixed bottom-6 right-6 left-6 bg-slate-900 text-white p-4 rounded-2xl font-bold flex items-center justify-center gap-2 shadow-2xl hover:bg-slate-800 transition-all"
      >
        <Plus className="w-5 h-5" /> יצירת אימון חדש
      </button>
    </div>
  );

  const renderBuilder = () => (
    <div className="min-h-screen bg-gray-50 p-4 pb-24 animate-in slide-in-from-bottom-10">
      <div className="flex items-center gap-4 mb-6">
        <button onClick={() => setView('dashboard')} className="p-2 bg-white rounded-full shadow-sm">
          <ChevronRight className="w-6 h-6 text-slate-800" />
        </button>
        <h2 className="text-2xl font-black text-slate-800">בניית אימון</h2>
      </div>

      <div className="bg-white p-5 rounded-3xl shadow-sm mb-6 border border-gray-100">
        <label className="block text-sm font-bold text-gray-700 mb-2">שם האימון</label>
        <input 
          type="text" 
          placeholder="לדוגמה: אימון גב ויד קדמית"
          value={newTemplate.name}
          onChange={(e) => setNewTemplate({...newTemplate, name: e.target.value})}
          className="w-full bg-gray-50 border-0 rounded-xl p-4 text-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
        />
      </div>

      <div className="space-y-4 mb-8">
        <h3 className="font-bold text-lg px-2 text-slate-800">תרגילים ({newTemplate.exercises.length})</h3>
        {newTemplate.exercises.map((ex, idx) => (
          <div key={idx} className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
            <div className="flex justify-between items-start mb-3">
              <span className="font-bold bg-blue-100 text-blue-800 w-8 h-8 flex items-center justify-center rounded-lg">{idx + 1}</span>
              <button onClick={() => {
                const arr = [...newTemplate.exercises];
                arr.splice(idx, 1);
                setNewTemplate({...newTemplate, exercises: arr});
              }} className="text-red-500 bg-red-50 p-2 rounded-lg"><X className="w-4 h-4"/></button>
            </div>
            <div className="font-bold text-lg mb-2">{ex.name}</div>
            <div className="flex gap-4 text-sm text-gray-500">
              <span className="bg-gray-50 px-3 py-1 rounded-lg">{ex.sets} סטים</span>
              <span className="bg-gray-50 px-3 py-1 rounded-lg">מנוחה: {ex.restTime} שנ'</span>
            </div>
          </div>
        ))}

        <div className="bg-slate-800 p-5 rounded-3xl text-white shadow-lg">
          <h4 className="font-bold mb-4 flex items-center gap-2"><Plus className="w-4 h-4" /> הוספת תרגיל</h4>
          <form onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const ex = {
              id: Date.now().toString(),
              name: formData.get('name'),
              sets: formData.get('sets'),
              restTime: formData.get('restTime')
            };
            if(ex.name && ex.sets) {
              setNewTemplate({...newTemplate, exercises: [...newTemplate.exercises, ex]});
              e.target.reset();
            }
          }} className="space-y-4">
            <input name="name" type="text" placeholder="שם התרגיל" required className="w-full bg-slate-700 border-0 rounded-xl p-3 placeholder-slate-400 text-white outline-none focus:ring-2 focus:ring-blue-500" />
            <div className="flex gap-4">
              <div className="flex-1">
                <label className="block text-xs mb-1 text-slate-400">מספר סטים</label>
                <input name="sets" type="number" min="1" defaultValue="3" required className="w-full bg-slate-700 border-0 rounded-xl p-3 text-white outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex-1">
                <label className="block text-xs mb-1 text-slate-400">מנוחה (שניות)</label>
                <input name="restTime" type="number" min="0" step="15" defaultValue="60" required className="w-full bg-slate-700 border-0 rounded-xl p-3 text-white outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <button type="submit" className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold p-3 rounded-xl transition-colors">
              הוסף תרגיל
            </button>
          </form>
        </div>
      </div>

      <button 
        onClick={saveTemplate}
        disabled={!newTemplate.name || newTemplate.exercises.length === 0}
        className="fixed bottom-6 right-6 left-6 bg-emerald-500 disabled:bg-gray-300 text-white p-4 rounded-2xl font-bold flex items-center justify-center gap-2 shadow-2xl transition-all"
      >
        <Save className="w-5 h-5" /> שמור אימון
      </button>
    </div>
  );

  const renderActiveWorkout = () => (
    <div className="min-h-screen bg-gray-50 pb-32 animate-in fade-in">
      <header className="bg-slate-900 text-white p-6 rounded-b-[2rem] shadow-lg sticky top-0 z-10">
        <div className="flex justify-between items-center mb-4">
          <button onClick={() => {
            if(window.confirm('לצאת מהאימון? ההתקדמות לא תשמר.')) {
              setView('dashboard');
              setCompletedSets({});
            }
          }} className="p-2 bg-slate-800 rounded-full">
            <X className="w-5 h-5" />
          </button>
          <div className="bg-blue-600/20 text-blue-400 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-2">
            <Activity className="w-3 h-3" /> אימון פעיל
          </div>
        </div>
        <h2 className="text-3xl font-black">{activeTemplate.name}</h2>
      </header>

      <main className="p-4 space-y-4">
        {activeTemplate.exercises.map((ex, exIdx) => (
          <div key={ex.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-xl text-slate-800">{ex.name}</h3>
              <div className="flex items-center gap-1 text-xs font-bold text-gray-500 bg-gray-100 px-2 py-1 rounded-lg">
                <Timer className="w-3 h-3" /> {ex.restTime}s
              </div>
            </div>
            
            <div className="flex gap-2 flex-wrap">
              {[...Array(parseInt(ex.sets))].map((_, setIdx) => {
                const setId = `${ex.id}-${setIdx}`;
                const isDone = completedSets[setId];
                return (
                  <button
                    key={setId}
                    onClick={() => toggleSet(setId, ex.restTime)}
                    className={`flex-1 min-w-[60px] py-4 rounded-xl font-bold text-lg transition-all border-2 flex items-center justify-center ${
                      isDone 
                        ? 'bg-emerald-500 border-emerald-500 text-white shadow-inner scale-95' 
                        : 'bg-gray-50 border-gray-200 text-gray-400 hover:border-blue-300'
                    }`}
                  >
                    {isDone ? <Check className="w-6 h-6" /> : setIdx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <button 
          onClick={finishWorkout}
          className="w-full mt-8 bg-slate-900 text-white p-4 rounded-2xl font-bold shadow-xl flex justify-center items-center gap-2 active:scale-95 transition-transform"
        >
          <Check className="w-5 h-5" /> סיים אימון ושמור
        </button>
      </main>

      {/* Floating Timer UI */}
      {timeLeft > 0 && (
        <div className="fixed bottom-6 left-4 right-4 bg-slate-900 text-white p-4 rounded-3xl shadow-2xl flex items-center justify-between z-50 border border-slate-700">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-full ${timeLeft <= 10 ? 'bg-red-500 animate-pulse' : 'bg-blue-600'}`}>
              <Timer className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase font-bold tracking-wider mb-1">זמן מנוחה</p>
              <p className={`text-3xl font-mono font-black leading-none ${timeLeft <= 10 ? 'text-red-400' : 'text-emerald-400'}`}>
                {timeLeft === 0 ? 'צא!' : formatTime(timeLeft)}
              </p>
            </div>
          </div>
          <button 
            onClick={() => { setTimeLeft(0); setIsTimerActive(false); }}
            className="text-sm font-bold text-slate-400 hover:text-white px-4 py-2 bg-slate-800 rounded-xl"
          >
            דלג
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-md mx-auto bg-gray-100 min-h-screen font-sans" dir="rtl">
      {view === 'dashboard' && renderDashboard()}
      {view === 'builder' && renderBuilder()}
      {view === 'active' && renderActiveWorkout()}
    </div>
  );
}