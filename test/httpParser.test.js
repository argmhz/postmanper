'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { findRequestAtLine, parseHttpRequests, substituteVariables } = require('../src/httpParser');

test('parseHttpRequests parses multiple request blocks', () => {
  const source = `
### 
GET {{BASE_URL}}/health
Accept: application/json

### 
POST {{BASE_URL}}/users
Content-Type: application/json

{"name":"Ada"}
`;

  const requests = parseHttpRequests(source);

  assert.equal(requests.length, 2);
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].url, '{{BASE_URL}}/health');
  assert.equal(requests[1].method, 'POST');
  assert.equal(requests[1].body, '{"name":"Ada"}');
});

test('findRequestAtLine returns request for active line', () => {
  const source = `
GET https://example.com

###
POST https://example.com/users
Content-Type: application/json

{"name":"Lin"}
`;
  const requests = parseHttpRequests(source);
  const request = findRequestAtLine(requests, 4);
  assert.ok(request);
  assert.equal(request.method, 'POST');
});

test('substituteVariables reports missing names', () => {
  const result = substituteVariables('{{BASE_URL}}/users/{{ID}}', { BASE_URL: 'https://example.com' });
  assert.equal(result.value, 'https://example.com/users/{{ID}}');
  assert.deepEqual(result.missing, ['ID']);
});
