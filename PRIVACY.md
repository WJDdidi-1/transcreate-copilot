# TransCreate Copilot Privacy Policy

**Effective date:** December 10, 2026
**Applies to:** the TransCreate Copilot Agent Skill, the `@transcreate/mcp-server` stdio server, and
the source code in the
[transcreate-copilot](https://github.com/WJDdidi-1/transcreate-copilot) repository.

TransCreate Copilot is an open-source writing tool. The short version: **the project runs no
server, has no accounts, and does not collect, track, sell, or share your data.** The MCP server
runs on your machine, calls no external LLM API, and stores only the optional persona file you
choose to create.

## 1. Who we are

TransCreate Copilot is a community open-source project, not a company. There is no TransCreate
account system, no TransCreate backend, and no telemetry endpoint.

For privacy questions or requests, open an issue at
<https://github.com/WJDdidi-1/transcreate-copilot/issues>. Please do not include API keys, private
drafts, or other sensitive material in a public issue.

## 2. What we do not collect

The project does **not** operate a server that receives your data. The Skill and MCP server have no
analytics, telemetry, crash reporting, advertising, fingerprinting, or tracking pixels. They do not
create a user profile and do not sell or rent data to anyone.

Specifically, the project does not collect or transmit:

- your browsing history or the list of sites you visit;
- keystrokes, mouse movements, or form activity;
- page content, posts, or messages you did not explicitly submit to a tool;
- your identity, email address, account credentials, or contacts;
- location data, device identifiers, or advertising identifiers;
- the text you ask the host agent to rewrite or audit.

The MCP server has no network client. It reads and writes only local files.

## 3. What is stored on your device

The MCP server stores the optional creator persona in:

```
~/.transcreate/persona.json
```

Set `TRANSCREATE_HOME` to move that directory. The file may contain:

- product background and audience notes;
- tech stack;
- voice and style preferences;
- links you choose to save;
- hard constraints (the built-in "never fabricate facts" constraint cannot be removed).

The persona is used only to make the tools return relevant guidance. It is created with `0600`
permissions in a `0700` directory, written atomically, and never uploaded.

**Retention and deletion:** the file remains until you delete it or run the reset helper. Remove it
with `rm ~/.transcreate/persona.json`; the project keeps no copy because it never receives one.

## 4. When text leaves your machine

The MCP server never sends text anywhere. However, the host agent you use (Claude Code, OpenCode,
Cursor, or another MCP client) has its own model provider and its own privacy policy. When you ask
that host to rewrite a draft, the host may send the draft to its configured model. That transfer is
between you and the host provider, not TransCreate.

If you need fully local processing, configure your host to use a local model. The audit,
playbook, vibe, and persona tools themselves remain local and deterministic.

## 5. Clipboard

The MCP server does not read or write the clipboard. Any copy/paste behavior belongs to your host
application.

## 6. Permissions and why they exist

The MCP server is a normal stdio process, not a browser extension. It needs:

- read/write access to `~/.transcreate` (or `TRANSCREATE_HOME`) for the persona file;
- permission to read its own package files and the Node.js runtime.

It does not request browser permissions, network access, or access to other directories.

## 7. Third parties

The project has no analytics, advertising, or data-sharing partners. The only third party involved
is the model provider configured in your host agent, under that provider's terms.

## 8. Security

- Persona writes use a temporary file plus atomic rename.
- The persona file is mode `0600`; the directory is mode `0700`.
- Symbolic links and oversized or malformed persona files are rejected instead of followed or
  overwritten.
- The server does not execute user text as code, shell commands, or SQL.

No system can be perfectly secure. If you find a vulnerability, report it privately through the
repository's security advisory flow rather than a public issue.

## 9. Children

The project is a developer tool and is not directed at children under 13. It does not knowingly
collect data from anyone.

## 10. Changes to this policy

Material changes will be noted in the repository's release notes and in this file's effective date.
Because the project collects no data, most changes will describe new local storage or new tools.

## 11. Machine-readable summary

```json
{
  "collects_data": false,
  "operates_server": false,
  "telemetry": false,
  "external_llm_calls": false,
  "network_calls": false,
  "local_storage": ["~/.transcreate/persona.json"],
  "storage_override": "TRANSCREATE_HOME",
  "sells_data": false,
  "shares_data": false,
  "accounts": false,
  "cookies": false
}
```

## 12. Contact

Open an issue at <https://github.com/WJDdidi-1/transcreate-copilot/issues> for privacy questions.
Do not include secrets or private drafts in a public issue.
