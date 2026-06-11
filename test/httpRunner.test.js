'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveRequest } = require('../src/httpRunner');

test('resolveRequest substitutes URL, headers, and body', () => {
  const result = resolveRequest(
    {
      method: 'POST',
      url: '{{BASE_URL}}/users',
      headers: {
        Authorization: 'Bearer {{TOKEN}}'
      },
      body: '{"name":"{{NAME}}"}',
      startLine: 0,
      endLine: 3,
      startOffset: 0,
      endOffset: 0,
      raw: '',
      variables: ['BASE_URL', 'TOKEN', 'NAME']
    },
    {
      BASE_URL: 'https://api.example.com',
      TOKEN: 'abc',
      NAME: 'Ada'
    }
  );

  assert.equal(result.request.url, 'https://api.example.com/users');
  assert.equal(result.request.headers.Authorization, 'Bearer abc');
  assert.equal(result.request.body, '{"name":"Ada"}');
  assert.deepEqual(result.missing, []);
});
