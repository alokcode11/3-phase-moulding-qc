export const ROLES = Object.freeze({
  SUPER_ADMIN: "SUPER_ADMIN",

  MANAGEMENT: "MANAGEMENT",

  OPERATIONS: "OPERATIONS",
});

export const ROLE_DASHBOARDS = Object.freeze({
  [ROLES.SUPER_ADMIN]: "/super-admin",

  [ROLES.MANAGEMENT]: "/management",

  [ROLES.OPERATIONS]: "/operations",
});

export function getDashboardPath(role) {
  if (!Object.hasOwn(ROLE_DASHBOARDS, role)) {
    return "/access-denied";
  }

  return ROLE_DASHBOARDS[role];
}