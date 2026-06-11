'use strict';

const HTTP_METHODS = new Set([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS'
]);

/**
 * @typedef {object} HttpRequest
 * @property {string} method
 * @property {string} url
 * @property {Record<string, string>} headers
 * @property {string} body
 * @property {number} startLine
 * @property {number} endLine
 * @property {number} startOffset
 * @property {number} endOffset
 * @property {string[]} variables
 * @property {string} raw
 */

/**
 * @param {string} source
 * @returns {HttpRequest[]}
 */
function parseHttpRequests(source) {
  const normalized = source.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  /** @type {{ text: string, startLine: number }[]} */
  const blocks = [];
  /** @type {string[]} */
  let current = [];
  let currentStartLine = 0;

  const pushCurrent = () => {
    const text = current.join('\n').trim();
    if (text) {
      blocks.push({ text, startLine: currentStartLine });
    }
    current = [];
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === '###') {
      pushCurrent();
      currentStartLine = index + 1;
      continue;
    }
    if (current.length === 0) {
      currentStartLine = index;
    }
    current.push(line);
  }
  pushCurrent();

  /** @type {HttpRequest[]} */
  const requests = [];
  let searchFrom = 0;

  for (const block of blocks) {
    const parsed = parseRequestBlock(block.text, block.startLine);
    if (!parsed) {
      continue;
    }
    const startOffset = normalized.indexOf(block.text, searchFrom);
    const endOffset = startOffset + block.text.length;
    searchFrom = endOffset;
    requests.push({
      ...parsed,
      startOffset,
      endOffset,
      raw: block.text
    });
  }

  return requests;
}

/**
 * @param {string} block
 * @param {number} startLine
 * @returns {HttpRequest | null}
 */
function parseRequestBlock(block, startLine) {
  const lines = block.split('\n');
  const filteredLines = lines.filter((line) => !line.trim().startsWith('#') || line.trim() === '###');
  if (filteredLines.length === 0) {
    return null;
  }

  const requestLineIndex = filteredLines.findIndex((line) => {
    const [method] = line.trim().split(/\s+/, 1);
    return HTTP_METHODS.has(method || '');
  });

  if (requestLineIndex === -1) {
    return null;
  }

  const requestLine = filteredLines[requestLineIndex].trim();
  const [method, url] = requestLine.split(/\s+/, 2);
  if (!method || !url) {
    return null;
  }

  /** @type {Record<string, string>} */
  const headers = {};
  let bodyStart = -1;

  for (let index = requestLineIndex + 1; index < filteredLines.length; index += 1) {
    const line = filteredLines[index];
    if (line.trim() === '' && bodyStart === -1) {
      bodyStart = index + 1;
      break;
    }
    if (bodyStart !== -1) {
      break;
    }
    const separatorIndex = line.indexOf(':');
    if (separatorIndex === -1) {
      bodyStart = index;
      break;
    }
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    if (!key) {
      bodyStart = index;
      break;
    }
    headers[key] = value;
  }

  const body =
    bodyStart === -1 ? '' : filteredLines.slice(bodyStart).join('\n').trim();

  return {
    method,
    url,
    headers,
    body,
    startLine,
    endLine: startLine + lines.length - 1,
    variables: extractVariables(block)
  };
}

/**
 * @param {HttpRequest[]} requests
 * @param {number} line
 * @returns {HttpRequest | null}
 */
function findRequestAtLine(requests, line) {
  return requests.find((request) => line >= request.startLine && line <= request.endLine) || null;
}

/**
 * @param {string} value
 * @returns {string[]}
 */
function extractVariables(value) {
  const matches = value.match(/\{\{\s*([A-Z0-9_]+)\s*\}\}/gi) || [];
  return [...new Set(matches.map((match) => match.replace(/[{}]/g, '').trim()))];
}

/**
 * @param {string} template
 * @param {Record<string, string>} values
 * @returns {{ value: string, missing: string[] }}
 */
function substituteVariables(template, values) {
  /** @type {Set<string>} */
  const missing = new Set();
  const value = template.replace(/\{\{\s*([A-Z0-9_]+)\s*\}\}/gi, (_, rawName) => {
    const name = String(rawName).trim();
    if (Object.prototype.hasOwnProperty.call(values, name)) {
      return values[name];
    }
    missing.add(name);
    return `{{${name}}}`;
  });
  return { value, missing: [...missing] };
}

module.exports = {
  extractVariables,
  findRequestAtLine,
  parseHttpRequests,
  substituteVariables
};
