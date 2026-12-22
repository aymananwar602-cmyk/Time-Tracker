/** Registration rules. The API checks the same rules again, so nothing depends on this screen alone. */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export interface PasswordCheck {
  label: string;
  met: boolean;
}

/** The password rules as a checklist that fills in while the person types. */
export function passwordChecks(password: string): PasswordCheck[] {
  return [
    { label: `At least ${PASSWORD_MIN} characters`, met: password.length >= PASSWORD_MIN },
    { label: 'A letter', met: /\p{L}/u.test(password) },
    { label: 'A digit', met: /\d/.test(password) },
  ];
}

export const passwordIsValid = (password: string) =>
  password.length <= PASSWORD_MAX && passwordChecks(password).every((check) => check.met);

export type MatchState = 'empty' | 'typing' | 'mismatch' | 'match';

/**
 * Whether the confirmation matches. While it is still a beginning of the password the person is
 * just typing, so it is not marked wrong yet.
 */
export function matchState(password: string, confirmation: string): MatchState {
  if (!confirmation) return 'empty';
  if (confirmation === password) return 'match';
  if (password.startsWith(confirmation)) return 'typing';
  return 'mismatch';
}

export interface RegisterForm {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export type RegisterProblems = Partial<Record<keyof RegisterForm | 'form', string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkRegistration({ name, email, password, confirmPassword }: RegisterForm): RegisterProblems {
  const problems: RegisterProblems = {};
  if (name.trim().length < 2) problems.name = 'Enter your full name.';
  if (!EMAIL.test(email.trim())) problems.email = 'Enter a valid email address.';
  if (password.length > PASSWORD_MAX) problems.password = `Use at most ${PASSWORD_MAX} characters.`;
  else if (!passwordIsValid(password)) problems.password = 'Use at least 8 characters, with a letter and a digit.';
  if (!confirmPassword) problems.confirmPassword = 'Enter your password again.';
  else if (confirmPassword !== password) problems.confirmPassword = 'The passwords do not match.';
  return problems;
}

/** What is sent to the API. The confirmation exists only on this screen and is never sent or stored. */
export function registrationRequest({ name, email, password }: RegisterForm) {
  return { name: name.trim(), email: email.trim().toLowerCase(), password };
}
