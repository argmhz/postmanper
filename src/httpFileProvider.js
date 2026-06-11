'use strict';

const path = require('path');
const vscode = require('vscode');

class HttpFileItem extends vscode.TreeItem {
  /**
   * @param {vscode.Uri} uri
   * @param {string} relativePath
   */
  constructor(uri, relativePath) {
    super(path.basename(relativePath), vscode.TreeItemCollapsibleState.None);
    this.uri = uri;
    this.resourceUri = uri;
    this.description = relativePath;
    this.tooltip = relativePath;
    this.command = {
      command: 'httpProjectRunner.openHttpFile',
      title: 'Open HTTP File',
      arguments: [uri]
    };
    this.contextValue = 'httpFile';
  }
}

class HttpFileProvider {
  constructor() {
    this._onDidChangeTreeData = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChangeTreeData.event;
  }

  refresh() {
    this._onDidChangeTreeData.fire();
  }

  /**
   * @returns {Promise<HttpFileItem[]>}
   */
  async getChildren() {
    const workspaceFolders = vscode.workspace.workspaceFolders || [];
    if (workspaceFolders.length === 0) {
      return [];
    }

    const seen = new Set();
    /** @type {HttpFileItem[]} */
    const items = [];
    const files = await vscode.workspace.findFiles('**/*.http', '**/node_modules/**');
    for (const uri of files) {
      const workspaceFolder = vscode.workspace.getWorkspaceFolder(uri);
      const relativePath = workspaceFolder ? vscode.workspace.asRelativePath(uri, false) : uri.fsPath;
      if (seen.has(relativePath)) {
        continue;
      }
      seen.add(relativePath);
      items.push(new HttpFileItem(uri, relativePath));
    }
    items.sort((left, right) => left.description.localeCompare(right.description));
    return items;
  }

  /**
   * @param {HttpFileItem} item
   */
  getTreeItem(item) {
    return item;
  }
}

module.exports = {
  HttpFileProvider
};
