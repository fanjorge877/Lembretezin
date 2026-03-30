import { useEffect, useState } from "react";
import { collection, query, where, onSnapshot, orderBy } from "firebase/firestore";
import { db, auth, handleFirestoreError, OperationType } from "../firebase";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MapPin, Clock, Image as ImageIcon } from "lucide-react";

interface Memory {
  id: string;
  item: string;
  location: string;
  description: string;
  imageUrl?: string;
  createdAt: string;
}

export function MemoryList() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth.currentUser) return;

    const q = query(
      collection(db, "memories"),
      where("userId", "==", auth.currentUser.uid)
      // Note: orderBy requires a composite index if used with where. 
      // We will sort client-side to avoid needing to create an index manually.
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as Memory[];
        
        // Sort by createdAt descending
        data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        
        setMemories(data);
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "memories");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (memories.length === 0) {
    return (
      <div className="text-center p-8 text-neutral-500">
        <ImageIcon className="w-12 h-12 mx-auto mb-4 opacity-20" />
        <p>Nenhuma memória salva ainda.</p>
        <p className="text-sm mt-2">Tire uma foto para começar a lembrar das coisas!</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 max-w-md mx-auto w-full">
      <h2 className="text-xl font-bold text-neutral-900 mb-4">Minhas Memórias</h2>
      {memories.map((memory) => (
        <div key={memory.id} className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
          {memory.imageUrl && (
            <div className="aspect-video w-full bg-neutral-100 relative">
              <img src={memory.imageUrl} alt={memory.item} className="w-full h-full object-cover" />
            </div>
          )}
          <div className="p-4 space-y-3">
            <div className="flex justify-between items-start">
              <h3 className="font-bold text-lg text-neutral-900 capitalize">{memory.item}</h3>
              <span className="text-xs text-neutral-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {format(new Date(memory.createdAt), "dd MMM, HH:mm", { locale: ptBR })}
              </span>
            </div>
            
            <div className="flex items-start gap-2 text-blue-600 bg-blue-50 p-3 rounded-xl">
              <MapPin className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="font-medium text-sm">{memory.location}</p>
            </div>
            
            <p className="text-sm text-neutral-600 leading-relaxed">
              {memory.description}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
