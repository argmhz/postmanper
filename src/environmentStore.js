'use strict';

const path = require('path');

const LOCAL_ENVIRONMENTS_KEY = 'httpProjectRunner.localEnvironmentOverrides';
const SELECTED_ENVIRONMENT_KEY = 'httpProjectRunner.selectedEnvironment';
const SHARED_ENVIRONMENT_RELATIVE_PATH = path.posix.join('.vscode', 'http-client.env.json');

/**
 * @typedef {{ environments: Record<string, Record<string, string>> }} EnvironmentSet
 */

/**
 * @param {any} context
 * @returns {Promise<EnvironmentSet>}
 */
async function getLocalEnvironmentSet(context) {
  return normalizeEnvironmentSet(context.workspaceState.get(LOCAL_ENVIRONMENTS_KEY));
}

/**
 * @param {any} context
 * @param {EnvironmentSet} environmentSet
 * @returns {Promise<void>}
 */
async function saveLocalEnvironmentSet(context, environmentSet) {
  await context.workspaceState.update(LOCAL_ENVIRONMENTS_KEY, normalizeEnvironmentSet(environmentSet));
}

/**
 * @param {any} context
 * @returns {string}
 */
function getSelectedEnvironment(context) {
  return context.workspaceState.get(SELECTED_ENVIRONMENT_KEY, 'default');
}

/**
 * @param {any} context
 * @param {string} environmentName
 * @returns {Promise<void>}
 */
async function setSelectedEnvironment(context, environmentName) {
  await context.workspaceState.update(SELECTED_ENVIRONMENT_KEY, environmentName);
}

/**
 * @param {EnvironmentSet | null | undefined} shared
 * @param {EnvironmentSet | null | undefined} local
 * @returns {string[]}
 */
function listEnvironmentNames(shared, local) {
  const names = new Set(['default']);
  for (const source of [shared, local]) {
    const environments = normalizeEnvironmentSet(source).environments;
    for (const name of Object.keys(environments)) {
      names.add(name);
    }
  }
  return [...names].sort();
}

/**
 * @param {EnvironmentSet | null | undefined} shared
 * @param {EnvironmentSet | null | undefined} local
 * @param {string} environmentName
 * @returns {Record<string, string>}
 */
function resolveEnvironmentValues(shared, local, environmentName) {
  const sharedSet = normalizeEnvironmentSet(shared).environments[environmentName] || {};
  const localSet = normalizeEnvironmentSet(local).environments[environmentName] || {};
  return {
    ...sharedSet,
    ...localSet
  };
}

/**
 * @param {EnvironmentSet | null | undefined} source
 * @returns {EnvironmentSet}
 */
function normalizeEnvironmentSet(source) {
  if (!source || typeof source !== 'object') {
    return { environments: {} };
  }
  const environments = {};
  for (const [environmentName, values] of Object.entries(source.environments || {})) {
    if (!values || typeof values !== 'object') {
      continue;
    }
    environments[environmentName] = {};
    for (const [key, value] of Object.entries(values)) {
      environments[environmentName][key] = String(value);
    }
  }
  return { environments };
}

module.exports = {
  LOCAL_ENVIRONMENTS_KEY,
  SELECTED_ENVIRONMENT_KEY,
  SHARED_ENVIRONMENT_RELATIVE_PATH,
  getLocalEnvironmentSet,
  getSelectedEnvironment,
  listEnvironmentNames,
  normalizeEnvironmentSet,
  resolveEnvironmentValues,
  saveLocalEnvironmentSet,
  setSelectedEnvironment
};
