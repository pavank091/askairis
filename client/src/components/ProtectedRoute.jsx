import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-600 dark:bg-[#0B0F19] dark:text-slate-300">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600 dark:text-indigo-400" />
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return children;
}
