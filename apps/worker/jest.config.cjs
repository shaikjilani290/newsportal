module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json', isolatedModules: true }] },
  moduleNameMapper: { '^@news/api/(.*)$': '<rootDir>/../api/src/$1', '^@news/api$': '<rootDir>/../api/src/index.ts' },
  moduleFileExtensions: ['ts', 'js', 'json'],
  testTimeout: 30000,
};
