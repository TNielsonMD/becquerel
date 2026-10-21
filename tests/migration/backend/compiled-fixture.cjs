// Deliberate test composition OUTSIDE backend/dist. Production startup has no
// synthetic-auth flag, fixture loader, token fallback, or test-module import.
const { createBackend } = require(process.argv[2]);
const user = { id: 'synthetic-compiled-user', email: 'sensitive@example.invalid', user_metadata: { role: 'administrator' } };
const backend = createBackend({
  diagnostic: event => console.info(JSON.stringify(event)),
  authDependencies: {
    verifyToken: async token => token === 'synthetic-compiled-token' ? { data: { user }, error: null } : { data: { user: null }, error: null },
    authorizeUser: async authUser => ({ authUser, profile: { userId: authUser.id, email: authUser.email }, preferences: {} }),
    developerPermission: async () => true,
    mappingPermission: async () => false,
  },
});
let closing = false;
const shutdown = () => {
  if (closing) return;
  closing = true;
  backend.shutdown().then(({ forced }) => process.exit(forced ? 1 : 0), () => process.exit(1));
};
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
backend.listen().then(({ port }) => process.send({ event: 'ready', port }), () => process.exit(1));
