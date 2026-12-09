# Dev.to article

**Title:** Translation wasn't the problem: building a transcreation layer for community writing

**Tags:** opensource, typescript, ai, webdev

I write a draft in Chinese, translate it, and then spend forty minutes deleting the parts that sound like a press release. The translation is grammatically fine. It is socially wrong.

That gap is the whole project. TransCreate Copilot is an open-source transcreation toolkit: it takes a native-language draft and reconstructs it for a specific community instead of translating it word for word.

## Why a better translation still fails

Reddit does not reward polished confidence. It rewards a person with a stake in the problem, writing plainly, with the failure included. X rewards a first line that earns the second. Product Hunt rewards makers who sound like makers.

A literal translation preserves grammar and loses all of that. It keeps the announcement and drops the reason anyone would answer.

## Design: rules as data

The core package is a rule registry. Each platform declares:

- community culture
- banned AI and marketing phrases
- structure guidance
- behaviors that attract downvotes or bans

The prompt builder renders those rules verbatim and validates the model response with zod. Adding a platform is a new rule file, not a prompt rewrite.

```ts
const rule = getPlatformById("reddit");
renderPlatformContext(rule);
```

The package stays browser-safe: no `node:fs`, no `process`. The Chrome extension bundles it directly.

## Zero-key by default

The extension works without an API key. It tries Chrome's built-in AI, then a local Ollama model, and otherwise assembles a complete prompt you can paste into any chatbot. A custom OpenAI-compatible endpoint remains an advanced option.

That choice is intentional: the tool should be testable before the user creates an account anywhere.

## The maintainer side is quota-aware

The repo also carries a small scheduler for the paid model subscriptions I share with other projects. It routes routine work to the main pool, review to a tight reviewer pool, and falls back to a local static engine when a pool is above its threshold. Snapshot state is local and git-ignored; missing state means safe defaults, never "assume free quota".

This is not a user feature. It is a constraint that keeps the project from eating the quota other work needs.

## What is missing

- The rule library covers Reddit, X, and Product Hunt. Other communities need their own files.
- The model can still flatten a distinctive voice. The rules catch phrases, not personality.
- The growth agent's live posting path is untested against real accounts. Dry run is the default.

If you write for a community that punishes outsider tone, what rule would you add? Concrete phrases and concrete red flags are more useful than a general request for "better localization".
