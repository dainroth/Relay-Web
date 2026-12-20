// Used by the sign-up checklist (live) and the signup action (enforced).
export const passwordRules: [label: string, test: (p: string) => boolean][] = [
  ["At least one lowercase letter", (p) => /[a-z]/.test(p)],
  ["Minimum 8 characters", (p) => p.length >= 8],
  ["At least one uppercase letter", (p) => /[A-Z]/.test(p)],
  ["At least one number", (p) => /\d/.test(p)],
  ["At least one special character", (p) => /[^A-Za-z0-9\s]/.test(p)],
  ["No spaces", (p) => !/\s/.test(p)],
];

export const passwordOk = (p: string) => passwordRules.every(([, test]) => test(p));
