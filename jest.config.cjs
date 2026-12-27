module.exports = {
  testMatch: ['**/tests/*.test.ts'],
  transform: { '^.+\\.ts$': '<rootDir>/tests/transform.cjs' },
};
