import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  verbose: true,
  testMatch: ['**/src/**/*.test.ts', '**/src/**/*.spec.ts'],
};

export default config;
