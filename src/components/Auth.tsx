import { signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "../firebase";
import { LogIn } from "lucide-react";

export function Auth() {
  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-neutral-50 p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center space-y-6">
        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <LogIn className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-bold text-neutral-900">Memory Assistant</h1>
        <p className="text-neutral-500">
          Never forget where you put your things again, and set voice reminders effortlessly.
        </p>
        <button
          onClick={handleLogin}
          className="w-full flex items-center justify-center gap-3 bg-neutral-900 text-white py-3 px-6 rounded-xl hover:bg-neutral-800 transition-colors font-medium"
        >
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5 bg-white rounded-full p-0.5" />
          Sign in with Google
        </button>
      </div>
    </div>
  );
}
