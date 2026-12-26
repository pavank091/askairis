import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  ArrowRight,
  Mail,
  UserRound,
  Loader2,
  Lock,
} from "lucide-react";
import { useAuth, MAX_ACCOUNTS } from "../context/AuthContext.jsx";
import { getApiError } from "../api/client.js";
import { ThemeToggle } from "../components/ThemeToggle.jsx";
import { AirisLogo } from "../components/AirisLogo.jsx";
import { Horizon } from "../components/Horizon.jsx";

export function AuthPage() {
  const { user, accounts, canAddAccount, login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAddAccount = searchParams.get("addAccount") === "1";

  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (user && !isAddAccount) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate("/");
    } catch (err) {
      setError(getApiError(err, "Authentication failed."));
    } finally {
      setSubmitting(false);
    }
  };

  const signingIn = mode === "login";
  return (
    <main className="auth-page">
      <div className="auth-brand"><AirisLogo bare />Airis</div>
      <div className="auth-theme"><ThemeToggle /></div>
      <section className="auth-art">
        <Horizon />
        <h1>Ask your PDFs.<br /><em>Find the source.</em></h1>
        <p>Explore your documents and follow each citation back to the page it came from.</p>
      </section>
      <section className="auth-form">
        <div className="w-full max-w-[384px]">
          {isAddAccount && user && (
            <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-indigo-600 dark:text-indigo-300">
              <ArrowLeft size={15} />Back to workspace
            </Link>
          )}
          <h2>{isAddAccount ? "Add another account" : signingIn ? "Welcome back" : "Create your account"}</h2>
          <p>
            {isAddAccount ? `${accounts.length} of ${MAX_ACCOUNTS} accounts saved in this browser.`
              : signingIn ? "Sign in to your Airis workspace." : "Get started with your PDFs in Airis."}
          </p>
          {isAddAccount && !canAddAccount && (
            <div className="feedback problem">
              Remove a saved account from your profile menu before adding another.
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-5">
            {!signingIn && (
              <div>
                <label htmlFor="name">Full name</label>
                <div className="auth-field">
                  <UserRound size={17} />
                  <input id="name" type="text" autoComplete="name" required value={name}
                    onChange={(e) => setName(e.target.value)} placeholder="Your name" />
                </div>
              </div>
            )}
            <div>
              <label htmlFor="email">Email address</label>
              <div className="auth-field">
                <Mail size={17} />
                <input id="email" type="email" autoComplete="email" required value={email}
                  onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>
            </div>
            <div>
              <label htmlFor="password">Password</label>
              <div className="auth-field">
                <Lock size={17} />
                <input id="password" type={showPassword ? "text" : "password"} required
                  autoComplete={signingIn ? "current-password" : "new-password"}
                  minLength={signingIn ? 1 : 6} value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={signingIn ? "Enter your password" : "At least 6 characters"} />
                <button type="button" onClick={() => setShowPassword((prev) => !prev)}
                  className="icon-button" aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            {error && <div className="feedback problem" role="alert">{error}</div>}
            <button type="submit" disabled={submitting || (isAddAccount && !canAddAccount)}
              className="primary-action mt-7 min-h-12 w-full">
              {signingIn ? "Sign in" : "Create account"}
              {submitting ? <Loader2 size={17} className="animate-spin" /> : <ArrowRight size={17} />}
            </button>
          </form>
          <div className="auth-switch">
            {signingIn ? "New to Airis?" : "Already have an account?"}{" "}
            <button type="button" disabled={submitting} onClick={() => {
              setMode(signingIn ? "register" : "login");
              setError("");
              setShowPassword(false);
            }}>
              {signingIn ? "Create an account" : "Sign in"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
