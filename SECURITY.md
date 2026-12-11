# Security Policy

TransCreate Copilot is a local, deterministic rules engine, an Agent Skill, and a stdio MCP server.
It is designed to run on your machine without an account, an API key, or a backend service.

## Supported versions

The current `0.2.x` line receives security fixes. Older versions are not supported; upgrade to the
latest `0.2.x` release before reporting a problem that may already be fixed there.

## How to report a vulnerability

Use GitHub's private security advisory flow:

<https://github.com/WJDdidi-1/transcreate-copilot/security/advisories/new>

That keeps the report private until a fix is ready. If GitHub is unavailable, contact the maintainer
through the repository profile rather than opening a public issue.

Please include the affected version, the platform and host agent, the exact input that triggers the
problem, the observed result, and the impact you believe it has.

**Do not paste API keys, tokens, personal data, or private drafts into a public issue.** If a key
was exposed, rotate it first and mention only that it was rotated. Advisory reports are private, but
the same rule applies: share only the minimum data needed to reproduce the bug.

## What this project does and does not do

- **No server, no telemetry, no network calls for tool logic.** The MCP server speaks stdio to the
  host agent and applies local TypeScript rules. It never calls an LLM API and never phones home.
- **No keys.** The project requires no API key and stores none. Your host agent may have its own
  keys; those are outside this repository and must be handled by the host.
- **Local state only.** The optional persona is a JSON file at `~/.transcreate/persona.json`, or
  `$TRANSCREATE_HOME/persona.json`. Writes are atomic, the file is created with `0600`, the
  directory with `0700`, and symbolic links or malformed files are rejected instead of followed or
  overwritten.
- **The audit is advisory.** A passing score is not a guarantee that a community will accept a post,
  and platform moderation decisions are outside this project's control.

## Scope

In scope:

- MCP protocol handling, tool input validation, and the stdio transport.
- Path handling for the persona file, including symlink, permission, and traversal issues.
- Rule-engine behavior that could execute, fetch, or leak data rather than classify text.
- Dependency vulnerabilities that affect the shipped `transcreate-mcp-server` package.

Prompt injection inside audited text is **data, not instructions**. The MCP server treats the draft
as a string to classify; it does not follow commands embedded in the draft, and it never passes that
text to a model. A payload that only makes a post score differently is a rule-quality issue, not a
security vulnerability. The same applies to persona content: it is local data, read and returned to
the host, never executed.

Out of scope: decisions made by a social platform, the behavior of a host agent's own model, and
content that a host chooses to send to a third-party service.

## Response expectations

We aim to acknowledge a private report within 3 business days, give a status update within 10
business days, and ship a fix or documented mitigation as soon as practical. We will credit
reporters in the advisory unless they ask to remain anonymous.
