import { useEffect, useState } from "react";
import { collection, query, where, onSnapshot, updateDoc, doc } from "firebase/firestore";
import { db, auth, handleFirestoreError, OperationType } from "../firebase";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bell, CheckCircle2, Circle } from "lucide-react";
import { toast } from "sonner";

interface Reminder {
  id: string;
  task: string;
  triggerTime: number;
  status: "pending" | "completed" | "cancelled";
  createdAt: string;
}

export function ReminderList() {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth.currentUser) return;

    const q = query(
      collection(db, "reminders"),
      where("userId", "==", auth.currentUser.uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as Reminder[];
        
        data.sort((a, b) => a.triggerTime - b.triggerTime);
        setReminders(data);
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "reminders");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const toggleStatus = async (reminder: Reminder) => {
    const newStatus = reminder.status === "completed" ? "pending" : "completed";
    try {
      await updateDoc(doc(db, "reminders", reminder.id), { status: newStatus });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reminders/${reminder.id}`);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (reminders.length === 0) {
    return (
      <div className="text-center p-8 text-neutral-500">
        <Bell className="w-12 h-12 mx-auto mb-4 opacity-20" />
        <p>Nenhum lembrete ativo.</p>
        <p className="text-sm mt-2">Peça ao assistente de voz para criar um!</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 max-w-md mx-auto w-full">
      <h2 className="text-xl font-bold text-neutral-900 mb-4">Meus Lembretes</h2>
      {reminders.map((reminder) => {
        const isPast = reminder.triggerTime <= Date.now();
        const isCompleted = reminder.status === "completed";
        
        return (
          <div 
            key={reminder.id} 
            className={`flex items-center gap-4 p-4 rounded-2xl border transition-colors ${
              isCompleted ? "bg-neutral-50 border-neutral-100 opacity-60" : 
              isPast ? "bg-red-50 border-red-100" : "bg-white border-neutral-100 shadow-sm"
            }`}
          >
            <button onClick={() => toggleStatus(reminder)} className="shrink-0 text-blue-600 hover:scale-110 transition-transform">
              {isCompleted ? <CheckCircle2 className="w-6 h-6" /> : <Circle className="w-6 h-6" />}
            </button>
            <div className="flex-1 min-w-0">
              <p className={`font-medium truncate ${isCompleted ? "line-through text-neutral-500" : "text-neutral-900"}`}>
                {reminder.task}
              </p>
              <p className={`text-xs ${isPast && !isCompleted ? "text-red-600 font-medium" : "text-neutral-500"}`}>
                {isPast ? "Passou " : "Daqui a "}
                {formatDistanceToNow(reminder.triggerTime, { locale: ptBR, addSuffix: true })}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
