# Chrome Web Store submission kit

Everything needed to publish **TransCreate Copilot 0.1.0** to the Chrome Web Store. Copy the
English or Chinese text from the listing files, paste the permission answers from
`permissions.md`, and upload the built ZIP.

## Privacy policy URL

Use this URL in the Chrome Web Store dashboard (Privacy practices → Privacy policy):

```
https://github.com/WJDdidi-1/transcreate-copilot/blob/main/PRIVACY.md
```

The policy lives at [`PRIVACY.md`](../../PRIVACY.md) in the repository root. It is public and
readable without a GitHub account. If the default branch ever changes from `main`, update the URL.

## Files in this folder

| File | Use |
| --- | --- |
| `listing-en.md` | English store name, short description, detailed description, category, language, and 5 keyword suggestions. |
| `listing-zh.md` | Simplified Chinese listing with the same product claims and structure. |
| `permissions.md` | Single purpose statement, per-permission justifications, remote-code statement, and data-use disclosure mapping. |
| `icon-source.svg` | Vector source for the extension icon. Exported to `apps/extension/public/icon/` at 16, 32, 48, and 128 px. |

## Rebuilding the icon set

The PNGs are rendered from the vector source, never upscaled from one another. With
`rsvg-convert` available:

```sh
for size in 16 32 48 128; do
  rsvg-convert -w "$size" -h "$size" \
    -o "apps/extension/public/icon/${size}.png" \
    "docs/store/icon-source.svg"
done
```

WXT copies `apps/extension/public/icon/` into the build and the manifest declares all four sizes.
Keep the icon free of text so it stays legible in the 16 px toolbar.

## Dashboard checklist

### 1. Package

- [ ] Build the production extension: `pnpm --filter extension build`
- [ ] Confirm `apps/extension/.output/chrome-mv3/manifest.json` lists `icons` at 16/32/48/128.
- [ ] Confirm the four PNGs exist in `.output/chrome-mv3/icon/` and are exactly 16×16, 32×32,
      48×48, and 128×128.
- [ ] Zip the **contents** of `.output/chrome-mv3/` (not the parent folder) and upload the ZIP.
      The release build also refreshes a copy outside the repository for local upload.

### 2. Store listing

- [ ] **Name:** `TransCreate Copilot`
- [ ] **Short description:** from `listing-en.md` or `listing-zh.md` (≤132 characters).
- [ ] **Detailed description:** from the matching listing file.
- [ ] **Category:** Productivity (secondary suggestion: Social & Communication).
- [ ] **Language:** English (United States) for `listing-en.md`; Chinese (Simplified) for
      `listing-zh.md`.
- [ ] **Keywords/tags:** the 5 suggestions in the listing file. Do not add unrelated ranking terms.
- [ ] **Graphic assets:** 128×128 store icon (use `icon/128.png`), at least one 1280×800 or
      640×400 screenshot of the real drawer and vibe-check panel. Screenshots must be captured from
      a real build; none are fabricated in this repository. Optional promo tiles can reuse the icon
      artwork and brand colors.

### 3. Privacy practices

- [ ] **Privacy policy:** paste the URL above.
- [ ] **Single purpose:** paste the one-sentence statement from `permissions.md`.
- [ ] **Permission justifications:** paste the matching paragraph from `permissions.md` for
      `storage`, `activeTab`, each host permission, each content-script match, and
      `web_accessible_resources`.
- [ ] **Remote code:** select “No, I am not using remote code” and paste the remote-code statement.
- [ ] **Data usage:** select that the extension does not collect user data. Use the disclosure
      mapping in `permissions.md` for the reviewer note: user-selected text is transmitted only on
      an explicit action to the AI service the user chose; the developer receives nothing.
- [ ] **Data sale:** not sold, not transferred to third parties for purposes unrelated to the
      extension's single purpose, and not used for creditworthiness or lending.
- [ ] **Certification:** confirm the three Chrome Web Store data-use certifications.

### 4. Distribution and review

- [ ] Set visibility (public or unlisted) and distribution regions.
- [ ] Add a support URL: `https://github.com/WJDdidi-1/transcreate-copilot/issues`
- [ ] Add the homepage URL: `https://github.com/WJDdidi-1/transcreate-copilot`
- [ ] Submit for review. Respond to reviewer questions with the actual code paths listed in
      `permissions.md`; do not claim features that are not in the package.

## Claims guardrails

Keep every piece of copy tied to shipped behavior:

- Zero-key default: silent in-place rewriting through Chrome built-in AI or the cached offline model; local Ollama and an optional custom API are also available.
- Local Ollama: optional, uses the user's own `localhost` server.
- Custom API key: optional BYOK, stored locally, sent only to the user's endpoint.
- Supported in-page sites: Reddit, X (including twitter.com), and Product Hunt only.
- No accounts, no project server, no analytics, no tracking, no ads, no data sale.
- No user counts, ratings, time-saved percentages, or customer logos unless they are real and
  documented later.
