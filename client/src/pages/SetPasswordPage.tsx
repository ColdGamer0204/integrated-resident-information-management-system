import { useState, type FormEvent } from "react";
import { Button, TextField } from "../components/ui";
import { useAuth } from "../features/auth/AuthProvider";

/** Shown after an invitation or password-reset email link: the staff member chooses their own password. */
export function SetPasswordPage() {
  const { user, setPassword } = useAuth();
  const [password, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm)
      return setError("The two passwords do not match.");
    setSaving(true);
    setError(await setPassword(password));
    setSaving(false);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 to-brand-700 p-4">
      <form
        onSubmit={onSubmit}
        noValidate
        className="grid w-full max-w-md gap-4 rounded-xl bg-white p-8 shadow-xl"
      >
        <div className="text-center">
          <img
            src="/assets/irims-logo-192.png"
            alt="IRIMS logo"
            width={192}
            height={192}
            className="mx-auto mb-3 h-20 w-20"
          />
          <h1 className="text-xl font-bold text-brand-900">
            Choose your password
          </h1>
          <p className="mt-1 break-all text-sm text-slate-500">{user?.email}</p>
        </div>
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={password}
          onChange={setPw}
        />
        <TextField
          label="Repeat the password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={setConfirm}
        />
        <Button type="submit" disabled={saving} className="w-full">
          {saving ? "Saving…" : "Save password and continue"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
