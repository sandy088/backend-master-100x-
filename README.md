# backend-master-100x

A static site that lists Claude Code skills, and a Claude Code plugin marketplace built from the same folders.

## Add a skill

1. Put the folder in `skills/<name>/`. It needs a `SKILL.md` whose `name` matches the folder.
2. Run `npm run build`.

The build creates the pages and downloads in `dist/`, plus `.claude-plugin/marketplace.json` and `plugins/`. Edit `skills/`, never `plugins/`. Commit both. To pick a skill's poster, add its colour and art (`flow` or `curves`) under `looks` in `site.config.json`; otherwise it gets a spare one. A filter box appears on the home page from 6 skills up.

## Preview

    npm install
    npm run preview

Open http://localhost:4173

## Publish

1. Push this folder to a public GitHub repository.
2. In `site.config.json`, set `repo` to `owner/name` and `url` to the site's address. Setting `repo` adds the plugin commands to each skill page.
3. Build, commit, then deploy `dist/`. `vercel.json` is ready for Vercel, and any static host works.

People can then install from inside Claude Code:

    /plugin marketplace add sandy088/backend-master-100x-
    /plugin install backend-engineering@backend-master-100x

## Anthropic's directory

Check a plugin with `claude plugin validate ./plugins/<name> --profile directory`, then submit it at https://claude.ai/directory/manage. Submitting needs a paid claude.ai plan.

The validator warns that no `version` is set. That is deliberate: without one, every commit reaches people as an update.

## Licence

MIT, see [LICENSE](LICENSE).
