export function normalizeEmail(email: string) { return email.trim().toLowerCase(); }
export function displayName(firstName: string, lastName: string) {
  const initial = firstName.trim().charAt(0).toUpperCase();
  return `${initial}. ${lastName.trim()}`;
}
