import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { AuthLayout } from '../components/AuthLayout';
import { Check, Circle } from 'lucide-react';
import { Button, cx, Field, PasswordInput } from '../components/ui';
import { matchState, passwordChecks, passwordIsValid } from '../lib/password';
import { supabase } from '../lib/supabase';

/** Opens from the reset email, for employees as well. The link itself signs the person in. */
export function ResetPassword() {
  const { session } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const match = matchState(password, confirmation);
  const ready = passwordIsValid(password) && match === 'match';
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setProblem('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setProblem(error.message);
    setDone(true);
    await supabase.auth.signOut();
  };

  if (done) {
    return (
      <AuthLayout title="Password changed" intro="Sign in with your new password, here or in the mobile app.">
        <Link to="/" className="font-semibold text-done underline underline-offset-4">
          Go to sign in
        </Link>
      </AuthLayout>
    );
  }
  if (session === null) {
    return (
      <AuthLayout title="This link has expired" intro="Reset links work once and only for a short time. Ask for a new one from the sign-in screen.">
        <Link to="/" className="font-semibold text-done underline underline-offset-4">
          Go to sign in
        </Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Choose a new password" intro="At least 8 characters, with a letter and a digit.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="New password">
          <PasswordInput required minLength={8} maxLength={72} autoComplete="new-password" className="h-11" value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <ul aria-label="Password rules" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {passwordChecks(password).map(({ label, met }) => (
            <li key={label} className={cx('flex items-center gap-1.5 transition-colors', met ? 'text-good' : 'text-faint')}>
              {met ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : <Circle aria-hidden className="size-3" strokeWidth={2.4} />}
              {label}
              <span className="sr-only">{met ? ', done' : ', not yet'}</span>
            </li>
          ))}
        </ul>
        <Field label="Confirm password">
          <PasswordInput
            required
            maxLength={72}
            autoComplete="new-password"
            aria-invalid={match === 'mismatch'}
            aria-describedby="match-note"
            className={cx('h-11', match === 'mismatch' && 'border-bad', match === 'match' && 'border-good')}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
        </Field>
        <p id="match-note" aria-live="polite" className={cx('-mt-2 min-h-5 text-sm', match === 'mismatch' ? 'text-bad' : 'text-good')}>
          {match === 'mismatch' ? 'The passwords do not match.' : match === 'match' && password ? 'Passwords match.' : ''}
        </p>
        {problem && (
          <p role="alert" className="rounded-xl bg-bad-fill px-3.5 py-2.5 text-sm text-bad">
            {problem}
          </p>
        )}
        <Button look="primary" type="submit" busy={busy || !session} disabled={!ready} className="h-11 w-full">
          Save password
        </Button>
      </form>
    </AuthLayout>
  );
}
