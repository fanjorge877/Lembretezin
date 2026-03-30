import { useState, useRef, useCallback } from "react";
import Webcam from "react-webcam";
import { Camera, Mic, Loader2, CheckCircle2 } from "lucide-react";
import { extractMemoryFromPhoto } from "../lib/gemini";
import { db, auth, handleFirestoreError, OperationType } from "../firebase";
import { collection, addDoc } from "firebase/firestore";
import { toast } from "sonner";

export function CameraView() {
  const webcamRef = useRef<Webcam>(null);
  const [image, setImage] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [success, setSuccess] = useState(false);

  const capture = useCallback(() => {
    const imageSrc = webcamRef.current?.getScreenshot();
    if (imageSrc) {
      setImage(imageSrc);
    }
  }, [webcamRef]);

  const startListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Speech recognition not supported in this browser. Please type instead.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "pt-BR"; // User asked in Portuguese
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => setIsRecording(true);
    recognition.onresult = (event: any) => {
      const current = event.resultIndex;
      const text = event.results[current][0].transcript;
      setTranscript(text);
    };
    recognition.onerror = (event: any) => {
      console.error(event.error);
      setIsRecording(false);
      toast.error("Error recording audio");
    };
    recognition.onend = () => {
      setIsRecording(false);
    };

    recognition.start();
  };

  const handleSave = async () => {
    if (!image || !transcript) {
      toast.error("Please take a photo and say where you put it.");
      return;
    }

    setIsProcessing(true);
    try {
      const memoryData = await extractMemoryFromPhoto(image, transcript);
      
      const payload = {
        userId: auth.currentUser?.uid,
        item: memoryData.item,
        location: memoryData.location,
        description: memoryData.description,
        imageUrl: image, // Note: This might be large, but we'll try to save it. If it fails, we can remove it.
        createdAt: new Date().toISOString(),
      };

      try {
        await addDoc(collection(db, "memories"), payload);
      } catch (e: any) {
        if (e.message.includes("exceeds the maximum size")) {
          // Fallback without image
          delete (payload as any).imageUrl;
          await addDoc(collection(db, "memories"), payload);
          toast.success("Saved without image due to size limits.");
        } else {
          handleFirestoreError(e, OperationType.CREATE, "memories");
        }
      }

      setSuccess(true);
      toast.success("Memory saved successfully!");
      setTimeout(() => {
        setImage(null);
        setTranscript("");
        setSuccess(false);
      }, 3000);
    } catch (error) {
      console.error(error);
      toast.error("Failed to process memory. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col items-center p-4 max-w-md mx-auto w-full space-y-6">
      <div className="w-full bg-neutral-900 rounded-2xl overflow-hidden aspect-[3/4] relative shadow-lg">
        {!image ? (
          <Webcam
            audio={false}
            ref={webcamRef as any}
            screenshotFormat="image/jpeg"
            videoConstraints={{ facingMode: "environment" }}
            className="w-full h-full object-cover"
            mirrored={false}
            disablePictureInPicture={true}
            forceScreenshotSourceSize={false}
            imageSmoothing={true}
            {...({} as any)}
          />
        ) : (
          <img src={image} alt="Captured" className="w-full h-full object-cover" />
        )}
        
        <div className="absolute bottom-6 left-0 right-0 flex justify-center">
          {!image ? (
            <button
              onClick={capture}
              className="w-16 h-16 bg-white rounded-full border-4 border-neutral-300 flex items-center justify-center hover:scale-105 transition-transform"
            >
              <Camera className="w-6 h-6 text-neutral-900" />
            </button>
          ) : (
            <button
              onClick={() => setImage(null)}
              className="px-4 py-2 bg-neutral-800/80 backdrop-blur text-white rounded-full text-sm font-medium hover:bg-neutral-700"
            >
              Retake Photo
            </button>
          )}
        </div>
      </div>

      <div className="w-full space-y-4">
        <div className="relative">
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="e.g. 'Aqui está a chave do carro...'"
            className="w-full p-4 pr-14 rounded-xl border border-neutral-200 bg-white focus:ring-2 focus:ring-blue-500 outline-none resize-none h-24"
          />
          <button
            onClick={startListening}
            className={`absolute right-3 bottom-3 p-2 rounded-full transition-colors ${
              isRecording ? "bg-red-100 text-red-600 animate-pulse" : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
            }`}
          >
            <Mic className="w-5 h-5" />
          </button>
        </div>

        <button
          onClick={handleSave}
          disabled={!image || !transcript || isProcessing || success}
          className="w-full py-4 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Processando...
            </>
          ) : success ? (
            <>
              <CheckCircle2 className="w-5 h-5" />
              Salvo!
            </>
          ) : (
            "Lembrar disso"
          )}
        </button>
      </div>
    </div>
  );
}
