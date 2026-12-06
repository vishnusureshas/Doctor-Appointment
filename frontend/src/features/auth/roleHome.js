export const ROLE_HOME = {
  PATIENT: '/patient',
  DOCTOR: '/doctor',
  ADMIN: '/admin',
  SUPER_ADMIN: '/admin',
};

export const roleHome = (role) => ROLE_HOME[role] ?? '/';

const ROLE_PATH_PREFIX = {
  PATIENT: '/patient',
  DOCTOR: '/doctor',
  ADMIN: '/admin',
  SUPER_ADMIN: '/admin',
};

export function safeRedirect(path, role) {
  const home = roleHome(role);
  if (!path) return home;

  const prefix = ROLE_PATH_PREFIX[role];
  if (!prefix) return home;

  const allowed = path.startsWith(prefix);

  if (!allowed && /^\/(patient|doctor|admin)(\/|$)/.test(path)) return home;
  return path;
}
