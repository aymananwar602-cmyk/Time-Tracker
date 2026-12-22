import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../auth/AuthProvider';
import { AuthLayout } from '../components/AuthLayout';
import { Button, Field, PasswordInput } from '../components/ui';
import { supabase } from '../lib/supabase';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setProblem(
        error.code === 'invalid_credentials' ? 'Email or password is incorrect.' : 'Signing in did not work. Check your connection and try again.',
      );
    }
    setBusy(false);
  };

  const forgot = async () => {
    if (!email.trim()) return setProblem('Enter your email first, then choose “Forgot password”.');
    setProblem('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/reset-password` });
    if (error?.status === 429) toast.error('Too many attempts. Wait a few minutes and try again.');
    else toast.success('If this email has an account, a reset link is on its way.');
  };

  return (
    <AuthLayout title="Sign in" intro="For managers and admins.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <input type="email" required autoComplete="username" autoFocus className="field h-11" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Password">
          <PasswordInput required autoComplete="current-password" className="h-11" value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        {problem && (
          <p role="alert" className="rounded-xl bg-bad-fill px-3.5 py-2.5 text-sm text-bad">
            {problem}
          </p>
        )}
        <Button look="primary" type="submit" busy={busy} className="h-11 w-full">
          Sign in
        </Button>
        <Button look="bare" onClick={() => void forgot()} className="w-full">
          Forgot password
        </Button>
      </form>
    </AuthLayout>
  );
}

/** Employees have a valid login, but nothing to do here. */
export function NoAccess() {
  const { me } = useAuth();
  return (
    <AuthLayout title="This is the manager dashboard" intro={`${me?.email} is an employee account. Use the mobile app to clock in and see your shifts.`}>
      <Button look="primary" className="h-11 w-full" onClick={() => void supabase.auth.signOut()}>
        Sign in with another account
      </Button>
    </AuthLayout>
  );
}
