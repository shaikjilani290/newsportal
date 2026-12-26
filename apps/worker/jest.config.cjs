module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json', isolatedModules: true }] },
  moduleNameMapper: { '^@news/shared$': '<rootDir>/../../packages/shared/src' },
  moduleFileExtensions: ['ts', 'js', 'json'],
  testTimeout: 30000,
};
