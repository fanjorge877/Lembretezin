import { useEffect, useState } from "react";
import { collection, query, where, onSnapshot, updateDoc, doc } from "firebase/firestore";
import { db, auth } from "../firebase";
import { toast } from "sonner";

export function GlobalReminders() {
  const [reminders, setReminders] = useState<any[]>([]);

  useEffect(() => {
    if (!auth.currentUser) return;

    // Only listen to pending reminders to save reads and processing
    const q = query(
      collection(db, "reminders"),
      where("userId", "==", auth.currentUser.uid),
      where("status", "==", "pending")
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setReminders(data);
      },
      (error) => {
        console.error("Error fetching reminders for notifications:", error);
      }
    );

    return () => unsubscribe();
  }, []);

  const playBeep = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
      
      setTimeout(() => {
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(1046.50, ctx.currentTime); // C6
        gain2.gain.setValueAtTime(0.1, ctx.currentTime);
        osc2.start();
        osc2.stop(ctx.currentTime + 0.3);
      }, 200);
    } catch (e) {
      // ignore audio errors
    }
  };

  useEffect(() => {
    if (reminders.length === 0) return;

    const interval = setInterval(() => {
      const now = Date.now();
      reminders.forEach((reminder) => {
        if (reminder.triggerTime <= now) {
          playBeep();
          
          // Trigger notification
          if (Notification.permission === "granted") {
            new Notification("Lembrete!", {
              body: reminder.task,
            });
          }
          
          // Always show toast as fallback (especially useful in iframes)
          toast("⏰ Lembrete!", { 
            description: reminder.task,
            duration: 10000,
            action: {
              label: "Ok",
              onClick: () => console.log("Reminder dismissed")
            }
          });
          
          // Mark as completed
          updateDoc(doc(db, "reminders", reminder.id), { status: "completed" }).catch((e) => {
            console.error("Failed to update reminder status", e);
          });
        }
      });
    }, 3000); // Check every 3 seconds

    return () => clearInterval(interval);
  }, [reminders]);

  useEffect(() => {
    if (Notification.permission !== "granted" && Notification.permission !== "denied") {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  return null; // This component doesn't render anything visible
}
