'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  listEnvironmentNames,
  normalizeEnvironmentSet,
  resolveEnvironmentValues
} = require('../src/environmentStore');

test('resolveEnvironmentValues prefers local overrides', () => {
  const shared = normalizeEnvironmentSet({
    environments: {
      dev: {
        BASE_URL: 'https://shared.example.com',
        TOKEN: 'shared-token'
      }
    }
  });
  const local = normalizeEnvironmentSet({
    environments: {
      dev: {
        TOKEN: 'local-token'
      }
    }
  });

  const result = resolveEnvironmentValues(shared, local, 'dev');

  assert.deepEqual(result, {
    BASE_URL: 'https://shared.example.com',
    TOKEN: 'local-token'
  });
});

test('listEnvironmentNames includes default and merges sources', () => {
  const names = listEnvironmentNames(
    { environments: { prod: {} } },
    { environments: { dev: {} } }
  );
  assert.deepEqual(names, ['default', 'dev', 'prod']);
});
