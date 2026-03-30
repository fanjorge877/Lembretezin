import { useState, useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./firebase";
import { Auth } from "./components/Auth";
import { CameraView } from "./components/CameraView";
import { VoiceAssistant } from "./components/VoiceAssistant";
import { MemoryList } from "./components/MemoryList";
import { ReminderList } from "./components/ReminderList";
import { GlobalReminders } from "./components/GlobalReminders";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Toaster } from "sonner";
import { Camera, Mic, List, Bell, LogOut } from "lucide-react";

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"camera" | "voice" | "memories" | "reminders">("camera");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <Auth />;
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col font-sans text-neutral-900 pb-20">
      <GlobalReminders />
      <header className="bg-white border-b border-neutral-200 px-4 py-3 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold">
            M
          </div>
          <h1 className="font-bold text-lg tracking-tight">Memory Assistant</h1>
        </div>
        <button
          onClick={() => auth.signOut()}
          className="p-2 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-full transition-colors"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      <main className="flex-1 overflow-y-auto">
        <ErrorBoundary>
          {activeTab === "camera" && <CameraView />}
          {activeTab === "voice" && <VoiceAssistant />}
          {activeTab === "memories" && <MemoryList />}
          {activeTab === "reminders" && <ReminderList />}
        </ErrorBoundary>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-neutral-200 px-6 py-3 flex justify-between items-center z-50 pb-safe">
        <button
          onClick={() => setActiveTab("camera")}
          className={`flex flex-col items-center gap-1 p-2 rounded-xl transition-colors ${
            activeTab === "camera" ? "text-blue-600" : "text-neutral-400 hover:text-neutral-900"
          }`}
        >
          <Camera className="w-6 h-6" />
          <span className="text-[10px] font-medium uppercase tracking-wider">Lembrar</span>
        </button>
        <button
          onClick={() => setActiveTab("voice")}
          className={`flex flex-col items-center gap-1 p-2 rounded-xl transition-colors ${
            activeTab === "voice" ? "text-blue-600" : "text-neutral-400 hover:text-neutral-900"
          }`}
        >
          <Mic className="w-6 h-6" />
          <span className="text-[10px] font-medium uppercase tracking-wider">Assistente</span>
        </button>
        <button
          onClick={() => setActiveTab("memories")}
          className={`flex flex-col items-center gap-1 p-2 rounded-xl transition-colors ${
            activeTab === "memories" ? "text-blue-600" : "text-neutral-400 hover:text-neutral-900"
          }`}
        >
          <List className="w-6 h-6" />
          <span className="text-[10px] font-medium uppercase tracking-wider">Memórias</span>
        </button>
        <button
          onClick={() => setActiveTab("reminders")}
          className={`flex flex-col items-center gap-1 p-2 rounded-xl transition-colors ${
            activeTab === "reminders" ? "text-blue-600" : "text-neutral-400 hover:text-neutral-900"
          }`}
        >
          <Bell className="w-6 h-6" />
          <span className="text-[10px] font-medium uppercase tracking-wider">Lembretes</span>
        </button>
      </nav>

      <Toaster position="top-center" />
    </div>
  );
}
