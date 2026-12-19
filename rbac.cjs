// TEMPORARY AUTH - replace with real provider
// Single source of truth for hierarchical RBAC roles and permissions.

const ROLE_ORDER = ['viewer', 'reporter', 'responder', 'admin'];

const PERMISSIONS = {
  'map:view': 'viewer',
  'route:find': 'viewer',
  'live:view': 'viewer',
  'observation:create': 'reporter',
  'observation:review': 'responder',
  'closure:create': 'responder',
  'closure:remove': 'responder',
  'status:view': 'admin',
  'demo:control': 'admin',
  'user:manage': 'admin',
};

function isValidRole(role) {
  return ROLE_ORDER.includes(role);
}

function normalizeRole(role) {
  return isValidRole(role) ? role : 'viewer';
}

function hasRole(userRole, minRole) {
  const userIdx = ROLE_ORDER.indexOf(normalizeRole(userRole));
  const minIdx = ROLE_ORDER.indexOf(minRole);
  return userIdx !== -1 && minIdx !== -1 && userIdx >= minIdx;
}

function requiredRoleFor(permission) {
  return PERMISSIONS[permission] || 'admin';
}

function hasPermission(userRole, permission) {
  return hasRole(userRole, requiredRoleFor(permission));
}

function getPermissionsForRole(role) {
  const clean = normalizeRole(role);
  return Object.keys(PERMISSIONS).filter(perm => hasPermission(clean, perm));
}

module.exports = {
  ROLE_ORDER,
  PERMISSIONS,
  isValidRole,
  normalizeRole,
  hasRole,
  requiredRoleFor,
  hasPermission,
  getPermissionsForRole,
};
