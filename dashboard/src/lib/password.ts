/** The same rules as the API and the app: 8 to 72 characters, with a letter and a digit. */
export const passwordChecks = (password: string) => [
  { label: 'At least 8 characters', met: password.length >= 8 },
  { label: 'A letter', met: /\p{L}/u.test(password) },
  { label: 'A digit', met: /\d/.test(password) },
];

export const passwordIsValid = (password: string) => password.length <= 72 && passwordChecks(password).every(({ met }) => met);

/** A confirmation that is still the start of the password is not wrong yet, only unfinished. */
export function matchState(password: string, confirmation: string): 'empty' | 'typing' | 'mismatch' | 'match' {
  if (!confirmation) return 'empty';
  if (confirmation === password) return 'match';
  return password.startsWith(confirmation) ? 'typing' : 'mismatch';
}
