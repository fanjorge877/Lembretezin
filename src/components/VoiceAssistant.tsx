import { useState, useRef, useEffect } from "react";
import { Mic, Loader2, Square, Volume2 } from "lucide-react";
import { ai } from "../lib/gemini";
import { Modality, LiveServerMessage, Type } from "@google/genai";
import { db, auth, handleFirestoreError, OperationType } from "../firebase";
import { collection, addDoc, getDocs, query, where } from "firebase/firestore";
import { toast } from "sonner";

export function VoiceAssistant() {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [transcript, setTranscript] = useState<string[]>([]);
  const sessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);

  const connect = async () => {
    setIsConnecting(true);
    try {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 16000,
      });

      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      sourceRef.current = audioContextRef.current.createMediaStreamSource(streamRef.current);
      processorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);

      const sessionPromise = ai.live.connect({
        model: "gemini-3.1-flash-live-preview",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction:
            "Você é um assistente de memória. Você ajuda o usuário a encontrar coisas que ele guardou e a definir lembretes. Responda sempre em português de forma amigável e concisa.",
          tools: [
            {
              functionDeclarations: [
                {
                  name: "findItem",
                  description: "Procura no banco de dados onde o usuário guardou um item.",
                  parameters: {
                    type: Type.OBJECT,
                    properties: {
                      item: {
                        type: Type.STRING,
                        description: "O nome do item que o usuário está procurando (ex: 'chave', 'carteira').",
                      },
                    },
                    required: ["item"],
                  },
                },
                {
                  name: "setReminder",
                  description: "Define um lembrete para o usuário.",
                  parameters: {
                    type: Type.OBJECT,
                    properties: {
                      task: {
                        type: Type.STRING,
                        description: "A tarefa a ser lembrada (ex: 'tomar remédio').",
                      },
                      timeInMinutes: {
                        type: Type.NUMBER,
                        description: "Em quantos minutos o lembrete deve disparar.",
                      },
                    },
                    required: ["task", "timeInMinutes"],
                  },
                },
              ],
            },
          ],
        },
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            setIsConnecting(false);
            processorRef.current!.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcm16 = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) {
                pcm16[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7fff;
              }
              const uint8Array = new Uint8Array(pcm16.buffer);
              let binary = "";
              for (let i = 0; i < uint8Array.byteLength; i++) {
                binary += String.fromCharCode(uint8Array[i]);
              }
              const base64Data = btoa(binary);
              sessionPromise.then((session) =>
                session.sendRealtimeInput({
                  audio: { data: base64Data, mimeType: "audio/pcm;rate=16000" },
                })
              );
            };
            sourceRef.current!.connect(processorRef.current!);
            processorRef.current!.connect(audioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle Audio Output
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
              const binaryString = atob(base64Audio);
              const len = binaryString.length;
              const bytes = new Uint8Array(len);
              for (let i = 0; i < len; i++) {
                bytes[i] = binaryString.charCodeAt(i);
              }
              const pcm16 = new Int16Array(bytes.buffer);
              const audioBuffer = audioContextRef.current!.createBuffer(1, pcm16.length, 24000);
              const channelData = audioBuffer.getChannelData(0);
              for (let i = 0; i < pcm16.length; i++) {
                channelData[i] = pcm16[i] / 0x7fff;
              }

              const source = audioContextRef.current!.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(audioContextRef.current!.destination);

              const currentTime = audioContextRef.current!.currentTime;
              if (nextPlayTimeRef.current < currentTime) {
                nextPlayTimeRef.current = currentTime;
              }
              source.start(nextPlayTimeRef.current);
              nextPlayTimeRef.current += audioBuffer.duration;
            }

            // Handle Interruption
            if (message.serverContent?.interrupted) {
              nextPlayTimeRef.current = 0;
            }

            // Handle Tool Calls
            const toolCall = message.toolCall;
            if (toolCall) {
              const functionCalls = toolCall.functionCalls;
              if (functionCalls && functionCalls.length > 0) {
                const call = functionCalls[0];
                let result = {};

                if (call.name === "findItem") {
                  const args = call.args as { item: string };
                  try {
                    const q = query(
                      collection(db, "memories"),
                      where("userId", "==", auth.currentUser?.uid)
                    );
                    const querySnapshot = await getDocs(q);
                    const memories = querySnapshot.docs.map((doc) => doc.data());
                    const found = memories.filter((m) =>
                      m.item.toLowerCase().includes(args.item.toLowerCase()) ||
                      m.description.toLowerCase().includes(args.item.toLowerCase())
                    );
                    if (found.length > 0) {
                      result = { success: true, location: found[0].location, description: found[0].description };
                    } else {
                      result = { success: false, message: "Item não encontrado nas memórias." };
                    }
                  } catch (e) {
                    result = { success: false, message: "Erro ao buscar item." };
                  }
                } else if (call.name === "setReminder") {
                  const args = call.args as { task: string; timeInMinutes: number };
                  try {
                    const triggerTime = Date.now() + args.timeInMinutes * 60000;
                    await addDoc(collection(db, "reminders"), {
                      userId: auth.currentUser?.uid,
                      task: args.task,
                      triggerTime,
                      status: "pending",
                      createdAt: new Date().toISOString(),
                    });
                    result = { success: true, message: "Lembrete salvo com sucesso." };
                    toast.success(`Lembrete definido: ${args.task} em ${args.timeInMinutes} min`);
                  } catch (e) {
                    result = { success: false, message: "Erro ao salvar lembrete." };
                  }
                }

                sessionPromise.then((session) => {
                  session.sendToolResponse({
                    functionResponses: [
                      {
                        id: call.id,
                        name: call.name,
                        response: result,
                      },
                    ],
                  });
                });
              }
            }
          },
          onerror: (error) => {
            console.error(error);
            toast.error("Erro na conexão com o assistente.");
            disconnect();
          },
          onclose: () => {
            disconnect();
          },
        },
      });

      sessionRef.current = sessionPromise;
    } catch (error) {
      console.error(error);
      toast.error("Erro ao iniciar o assistente.");
      setIsConnecting(false);
    }
  };

  const disconnect = () => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (sessionRef.current) {
      sessionRef.current.then((session: any) => session.close());
      sessionRef.current = null;
    }
    setIsConnected(false);
    setIsConnecting(false);
  };

  return (
    <div className="flex flex-col items-center justify-center p-8 space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-neutral-900">Assistente de Voz</h2>
        <p className="text-neutral-500">
          Pergunte onde guardou algo ou peça para criar um lembrete.
        </p>
      </div>

      <div className="relative flex items-center justify-center w-48 h-48">
        {isConnected && (
          <div className="absolute inset-0 bg-blue-100 rounded-full animate-ping opacity-75"></div>
        )}
        <button
          onClick={isConnected ? disconnect : connect}
          disabled={isConnecting}
          className={`relative z-10 w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl ${
            isConnected
              ? "bg-red-500 hover:bg-red-600 text-white scale-110"
              : "bg-blue-600 hover:bg-blue-700 text-white"
          }`}
        >
          {isConnecting ? (
            <Loader2 className="w-12 h-12 animate-spin" />
          ) : isConnected ? (
            <Square className="w-10 h-10 fill-current" />
          ) : (
            <Mic className="w-12 h-12" />
          )}
        </button>
      </div>

      <div className="text-center">
        {isConnected ? (
          <div className="flex items-center gap-2 text-blue-600 font-medium">
            <Volume2 className="w-5 h-5 animate-pulse" />
            Ouvindo... Pode falar!
          </div>
        ) : (
          <p className="text-neutral-500 font-medium">Toque para falar</p>
        )}
      </div>
    </div>
  );
}
