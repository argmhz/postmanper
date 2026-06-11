'use strict';

const path = require('path');
const vscode = require('vscode');
const {
  getLocalEnvironmentSet,
  getSelectedEnvironment,
  listEnvironmentNames,
  normalizeEnvironmentSet,
  resolveEnvironmentValues,
  saveLocalEnvironmentSet,
  setSelectedEnvironment,
  SHARED_ENVIRONMENT_RELATIVE_PATH
} = require('./environmentStore');
const { HttpFileProvider } = require('./httpFileProvider');
const { parseHttpRequests, findRequestAtLine } = require('./httpParser');
const { resolveRequest, runHttpRequest } = require('./httpRunner');
const { ResponsePanel } = require('./responsePanel');

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  const fileProvider = new HttpFileProvider();
  const responsePanel = new ResponsePanel();
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);

  statusBarItem.command = 'httpProjectRunner.selectEnvironment';
  statusBarItem.show();

  const refreshStatusBar = async () => {
    statusBarItem.text = `$(globe) HTTP Env: ${getSelectedEnvironment(context)}`;
    statusBarItem.tooltip = 'Select active HTTP environment';
  };

  context.subscriptions.push(
    statusBarItem,
    vscode.window.registerTreeDataProvider('httpProjectRunner.files', fileProvider),
    vscode.commands.registerCommand('httpProjectRunner.openHttpFile', async (uri) => {
      const document = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(document, { preview: false });
    }),
    vscode.commands.registerCommand('httpProjectRunner.refreshFiles', () => {
      fileProvider.refresh();
    }),
    vscode.commands.registerCommand('httpProjectRunner.selectEnvironment', async () => {
      await selectEnvironment(context);
      await refreshStatusBar();
    }),
    vscode.commands.registerCommand('httpProjectRunner.manageEnvironments', async () => {
      await manageEnvironments(context);
      await refreshStatusBar();
    }),
    vscode.commands.registerCommand('httpProjectRunner.openSharedEnvironmentFile', async () => {
      await openSharedEnvironmentFile();
    }),
    vscode.commands.registerCommand('httpProjectRunner.runActiveRequest', async () => {
      await runActiveRequest(context, responsePanel);
    })
  );

  refreshStatusBar();
}

async function runActiveRequest(context, responsePanel) {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId === 'binary') {
    void vscode.window.showErrorMessage('Open a .http file before running a request.');
    return;
  }

  if (path.extname(editor.document.uri.fsPath) !== '.http') {
    void vscode.window.showErrorMessage('The active editor is not a .http file.');
    return;
  }

  const requests = parseHttpRequests(editor.document.getText());
  const request = findRequestAtLine(requests, editor.selection.active.line);
  if (!request) {
    void vscode.window.showErrorMessage('No HTTP request found at the current cursor position.');
    return;
  }

  const sharedEnvironmentSet = await loadSharedEnvironmentSet();
  const localEnvironmentSet = await getLocalEnvironmentSet(context);
  const selectedEnvironment = getSelectedEnvironment(context);
  const variables = await ensureVariables(
    context,
    selectedEnvironment,
    sharedEnvironmentSet,
    localEnvironmentSet,
    request.variables
  );

  const resolved = resolveRequest(request, variables);
  if (resolved.missing.length > 0) {
    void vscode.window.showErrorMessage(`Missing variables: ${resolved.missing.join(', ')}`);
    return;
  }

  try {
    const result = await runHttpRequest(resolved.request);
    responsePanel.show(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`Request failed: ${message}`);
  }
}

async function selectEnvironment(context) {
  const sharedEnvironmentSet = await loadSharedEnvironmentSet();
  const localEnvironmentSet = await getLocalEnvironmentSet(context);
  const environmentNames = listEnvironmentNames(sharedEnvironmentSet, localEnvironmentSet);
  const current = getSelectedEnvironment(context);
  const selected = await vscode.window.showQuickPick(
    environmentNames.map((name) => ({
      label: name,
      description: name === current ? 'Current' : ''
    })),
    {
      placeHolder: 'Select active HTTP environment'
    }
  );

  if (!selected) {
    return;
  }
  await setSelectedEnvironment(context, selected.label);
}

async function manageEnvironments(context) {
  const action = await vscode.window.showQuickPick(
    [
      { label: 'Create environment' },
      { label: 'Rename environment' },
      { label: 'Delete local environment' },
      { label: 'Edit local variables' },
      { label: 'Open shared environment file' }
    ],
    {
      placeHolder: 'Choose environment action'
    }
  );

  if (!action) {
    return;
  }

  if (action.label === 'Open shared environment file') {
    await openSharedEnvironmentFile();
    return;
  }

  const localEnvironmentSet = await getLocalEnvironmentSet(context);
  const sharedEnvironmentSet = await loadSharedEnvironmentSet();

  switch (action.label) {
    case 'Create environment':
      await createEnvironment(context, localEnvironmentSet);
      break;
    case 'Rename environment':
      await renameEnvironment(context, localEnvironmentSet, sharedEnvironmentSet);
      break;
    case 'Delete local environment':
      await deleteEnvironment(context, localEnvironmentSet, sharedEnvironmentSet);
      break;
    case 'Edit local variables':
      await editLocalVariables(context, localEnvironmentSet, sharedEnvironmentSet);
      break;
    default:
      break;
  }
}

async function createEnvironment(context, localEnvironmentSet) {
  const name = await vscode.window.showInputBox({
    prompt: 'Environment name',
    placeHolder: 'dev'
  });
  if (!name) {
    return;
  }
  const normalized = normalizeEnvironmentSet(localEnvironmentSet);
  normalized.environments[name] = normalized.environments[name] || {};
  await saveLocalEnvironmentSet(context, normalized);
  await setSelectedEnvironment(context, name);
}

async function renameEnvironment(context, localEnvironmentSet, sharedEnvironmentSet) {
  const names = listEnvironmentNames(sharedEnvironmentSet, localEnvironmentSet);
  const selection = await vscode.window.showQuickPick(names, {
    placeHolder: 'Select environment to rename'
  });
  if (!selection) {
    return;
  }
  const nextName = await vscode.window.showInputBox({
    prompt: `Rename ${selection} to`,
    value: selection
  });
  if (!nextName || nextName === selection) {
    return;
  }

  const normalized = normalizeEnvironmentSet(localEnvironmentSet);
  const currentValues =
    normalized.environments[selection] ||
    normalizeEnvironmentSet(sharedEnvironmentSet).environments[selection] ||
    {};
  normalized.environments[nextName] = { ...currentValues };
  delete normalized.environments[selection];
  await saveLocalEnvironmentSet(context, normalized);
  if (getSelectedEnvironment(context) === selection) {
    await setSelectedEnvironment(context, nextName);
  }
}

async function deleteEnvironment(context, localEnvironmentSet, sharedEnvironmentSet) {
  const names = listEnvironmentNames(sharedEnvironmentSet, localEnvironmentSet)
    .filter((name) => name in normalizeEnvironmentSet(localEnvironmentSet).environments);
  if (names.length === 0) {
    void vscode.window.showInformationMessage('No local environments to delete.');
    return;
  }

  const selection = await vscode.window.showQuickPick(names, {
    placeHolder: 'Select local environment to delete'
  });
  if (!selection) {
    return;
  }
  const normalized = normalizeEnvironmentSet(localEnvironmentSet);
  delete normalized.environments[selection];
  await saveLocalEnvironmentSet(context, normalized);
  if (getSelectedEnvironment(context) === selection) {
    await setSelectedEnvironment(context, 'default');
  }
}

async function editLocalVariables(context, localEnvironmentSet, sharedEnvironmentSet) {
  const names = listEnvironmentNames(sharedEnvironmentSet, localEnvironmentSet);
  const selection = await vscode.window.showQuickPick(names, {
    placeHolder: 'Select environment to edit'
  });
  if (!selection) {
    return;
  }

  const mergedValues = resolveEnvironmentValues(sharedEnvironmentSet, localEnvironmentSet, selection);
  const action = await vscode.window.showQuickPick(
    [
      { label: 'Set variable' },
      { label: 'Delete local variable' }
    ],
    {
      placeHolder: 'Choose variable action'
    }
  );
  if (!action) {
    return;
  }

  const normalized = normalizeEnvironmentSet(localEnvironmentSet);
  normalized.environments[selection] = normalized.environments[selection] || {};

  if (action.label === 'Set variable') {
    const key = await vscode.window.showInputBox({
      prompt: 'Variable key',
      placeHolder: 'BASE_URL'
    });
    if (!key) {
      return;
    }
    const value = await vscode.window.showInputBox({
      prompt: `Value for ${key}`,
      value: mergedValues[key] || ''
    });
    if (typeof value !== 'string') {
      return;
    }
    normalized.environments[selection][key] = value;
    await saveLocalEnvironmentSet(context, normalized);
    return;
  }

  const localKeys = Object.keys(normalized.environments[selection]);
  if (localKeys.length === 0) {
    void vscode.window.showInformationMessage('No local variables to delete.');
    return;
  }
  const key = await vscode.window.showQuickPick(localKeys, {
    placeHolder: 'Select local variable to delete'
  });
  if (!key) {
    return;
  }
  delete normalized.environments[selection][key];
  await saveLocalEnvironmentSet(context, normalized);
}

async function openSharedEnvironmentFile() {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    void vscode.window.showErrorMessage('Open a workspace folder first.');
    return;
  }

  const target = vscode.Uri.joinPath(workspaceFolder.uri, SHARED_ENVIRONMENT_RELATIVE_PATH);
  try {
    await vscode.workspace.fs.stat(target);
  } catch {
    await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(workspaceFolder.uri, '.vscode'));
    const initial = JSON.stringify({ environments: { default: {} } }, null, 2);
    await vscode.workspace.fs.writeFile(target, Buffer.from(initial, 'utf8'));
  }

  const document = await vscode.workspace.openTextDocument(target);
  await vscode.window.showTextDocument(document, { preview: false });
}

async function loadSharedEnvironmentSet() {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    return { environments: {} };
  }
  const target = vscode.Uri.joinPath(workspaceFolder.uri, SHARED_ENVIRONMENT_RELATIVE_PATH);
  try {
    const buffer = await vscode.workspace.fs.readFile(target);
    const parsed = JSON.parse(Buffer.from(buffer).toString('utf8'));
    return normalizeEnvironmentSet(parsed);
  } catch {
    return { environments: {} };
  }
}

async function ensureVariables(context, selectedEnvironment, sharedEnvironmentSet, localEnvironmentSet, variableNames) {
  const values = resolveEnvironmentValues(sharedEnvironmentSet, localEnvironmentSet, selectedEnvironment);
  const normalizedLocal = normalizeEnvironmentSet(localEnvironmentSet);
  normalizedLocal.environments[selectedEnvironment] = normalizedLocal.environments[selectedEnvironment] || {};

  for (const variableName of variableNames) {
    if (Object.prototype.hasOwnProperty.call(values, variableName)) {
      continue;
    }

    const variableValue = await vscode.window.showInputBox({
      prompt: `Value for ${variableName} in environment ${selectedEnvironment}`,
      ignoreFocusOut: true
    });

    if (typeof variableValue !== 'string' || variableValue.length === 0) {
      continue;
    }

    values[variableName] = variableValue;
    const storageChoice = await vscode.window.showQuickPick(
      [
        { label: 'Use only now' },
        { label: 'Save to local environment' }
      ],
      {
        placeHolder: `Store ${variableName}?`
      }
    );

    if (storageChoice?.label === 'Save to local environment') {
      normalizedLocal.environments[selectedEnvironment][variableName] = variableValue;
      await saveLocalEnvironmentSet(context, normalizedLocal);
    }
  }

  return values;
}

function deactivate() {}

module.exports = {
  activate,
  deactivate
};
