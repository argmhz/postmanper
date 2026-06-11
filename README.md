# HTTP Project Runner

Run `.http` files in VS Code with project-level environments and local secret overrides.

## Features

- Side panel listing all `.http` files in the current workspace.
- Run the active request in the current editor.
- Pick an active environment such as `default`, `dev`, or `prod`.
- Resolve `{{VARIABLES}}` from shared project config or local workspace overrides.
- Prompt for missing variables and optionally store them locally.

## Shared environment file

Create `.vscode/http-client.env.json` in your workspace:

```json
{
  "environments": {
    "default": {
      "BASE_URL": "http://localhost:3000"
    },
    "dev": {
      "TOKEN": ""
    }
  }
}
```

Use the `HTTP Project Runner: Open Shared Environment File` command to create or edit it.

## Notes

- Requests are split with `###`.
- Variables use `{{NAME}}`.
- The runner executes the request where the cursor currently sits.

## Package

To build a `.vsix` for local installation:

```bash
npm install
npm run package
```

That produces a file like `http-project-runner-0.0.1.vsix`, which you can install in VS Code with `Extensions > ... > Install from VSIX...`.
