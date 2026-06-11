'use strict';

const { substituteVariables } = require('./httpParser');

/**
 * @typedef {object} RunResult
 * @property {number} status
 * @property {string} statusText
 * @property {Record<string, string>} headers
 * @property {string} body
 * @property {string} url
 * @property {string} method
 */

/**
 * @param {import('./httpParser').HttpRequest} request
 * @param {Record<string, string>} variables
 * @returns {{ request: import('./httpParser').HttpRequest, missing: string[] }}
 */
function resolveRequest(request, variables) {
  const url = substituteVariables(request.url, variables);
  const body = substituteVariables(request.body, variables);
  /** @type {Record<string, string>} */
  const headers = {};
  /** @type {Set<string>} */
  const missing = new Set([...url.missing, ...body.missing]);

  for (const [key, value] of Object.entries(request.headers)) {
    const resolved = substituteVariables(value, variables);
    headers[key] = resolved.value;
    for (const name of resolved.missing) {
      missing.add(name);
    }
  }

  return {
    request: {
      ...request,
      url: url.value,
      headers,
      body: body.value
    },
    missing: [...missing]
  };
}

/**
 * @param {import('./httpParser').HttpRequest} request
 * @returns {Promise<RunResult>}
 */
async function runHttpRequest(request) {
  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body ? request.body : undefined
  });

  /** @type {Record<string, string>} */
  const headers = {};
  response.headers.forEach((value, key) => {
    headers[key] = value;
  });

  return {
    status: response.status,
    statusText: response.statusText,
    headers,
    body: await response.text(),
    url: request.url,
    method: request.method
  };
}

module.exports = {
  resolveRequest,
  runHttpRequest
};
