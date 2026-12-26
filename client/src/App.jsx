import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { ProtectedRoute } from "./components/ProtectedRoute.jsx";

// Keep the chat renderer and workspace tools out of the sign-in bundle.
const AuthPage = lazy(() => import("./pages/AuthPage.jsx").then((m) => ({ default: m.AuthPage })));
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage.jsx").then((m) => ({ default: m.DashboardPage }))
);
const SharedChatPage = lazy(() =>
  import("./pages/SharedChatPage.jsx").then((m) => ({ default: m.SharedChatPage }))
);

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={
            <div role="status" className="grid h-dvh place-items-center text-sm text-slate-500 dark:text-slate-300">
              Loading Airis…
            </div>
          }>
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/share/:shareId" element={<SharedChatPage />} />
              <Route path="/" element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              } />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
