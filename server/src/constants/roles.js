// Centralized application accesss roles 

export const ROLES = Object.freeze({
    SUPER_ADMIN: "SUPER_ADMIN",
    MANAGEMENT: "MANAGEMENT",
    OPERATIONS: "OPERATIONS"
});

export const ROLE_LEVELS = Object.freeze({
    [ROLES.SUPER_ADMIN]: 1,
    [ROLES.MANAGEMENT]: 2,
    [ROLES.OPERATIONS]: 3
});

//list of valild roles for DB validiation
export const ROLE_VALUES = Object.freeze(Object.values(ROLES));