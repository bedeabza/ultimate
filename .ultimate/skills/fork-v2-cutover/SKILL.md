---
name: fork-v2-cutover
description: Switch this fork's clone and every project running from it from the pre-v2 fork to upstream v2, with the user at the keyboard. Use once, when the user is ready to run the cutover, or to roll it back.
---

# Cut this fork over to v2

Every project on this machine runs from this one clone (a global `ultimate` link to it), and a running instance
hot-reloads `extensions/` and `web/` and restarts itself when a facet fails to load after a core change. So the clone
switches only while **every instance is stopped**: otherwise the old cores load v2 facets, restart, and migrate their
homes at once. The user does the stop and start steps; you prepare and check.

## Before (the day before is fine)

1. List the instances: `ps -axo pid,command | grep 'bin/ultimate.ts' | grep -v grep` and each one's cwd
   (`lsof -a -p <pid> -d cwd`). Expect one per project home under `~/.ultimate/projects/`.
2. Note one-shot script automations still waiting (they are dropped by the migration) and let them finish or write
   down what they wait for. Running script processes under `~/.ultimate/automations/` must be killed after the stop.
3. Check no `~/.ultimate/projects/*/pending-chapter.json` exists.
4. The v2 branch is merged into the fork's `main` with `git merge -s ours` (old history kept as a parent, content
   v2) but **not yet checked out in the clone**. Tag the old tip: `git tag fork-v1-final <old main>` and push the tag.

## Cutover (with the user)

1. The user stops every instance (each `pnpm start` / `ultimate` process, through its own terminal or supervisor).
   Confirm with the `ps` above that none is left, then kill leftover script automation processes
   (`pgrep -fl '.ultimate/automations/'`, `pgrep -fl '.ultimate/automations/local-migrate'`).
2. Back up the whole home as an APFS clone (instant, little extra disk): `cp -cR ~/.ultimate ~/.ultimate-pre-v2-$(date +%F)`.
3. Switch the clone: `cd <clone> && git checkout main && git pull --ff-only && pnpm install --frozen-lockfile`.
4. Edit `~/.ultimate/settings.json` (show the user the diff):
   - remove deleted extensions from `extensions.enable`/`disable`: `acp`, `antigravity`, `debug`, `dream`, `health`,
     `info`, `notices`, `page-agent`, `phase`, `plan`, `presence`, `questions`, `reel`, `review`,
     `screen-recorder`, `sender`, `share`, `side-chat`, `splash`, `todos`, `video`, `viewers`, `voice`, `voice-live`;
     `mcp` is on by default and can leave `enable`;
   - replace `mcp.servers` with the top-level `mcpServers` (same `url` entries).
5. The user starts the Ultimate project first. Check: it boots, the Inbox shows the `v2 migration` to-do, the mcp
   chip shows each server as `signin`; the user clicks **Sign in** for each (a browser on this machine).
6. Run the `migrate-to-v2` skill there (clone `skills/migrate-to-v2/SKILL.md`).
7. Then each other project, one at a time: start it, check `ultimate.extensions()` for load errors (project
   extensions under `<project>/.ultimate/extensions/`), run `migrate-to-v2` in it. A project with chapters gets
   `<home>/backups/pre-v2-<time>/`; only the active chapter stays browsable.
8. Update user skills that call MCP: `tools.mcp({action:'call', server, tool, arguments})` becomes
   `tools.mcp({server, tool, args})`, `mcp {action:'tools', server, tool}` becomes `mcp {server, match: '^tool$'}`,
   and `save` stays.

## Rollback

Stop every instance, `git checkout fork-v1-final && pnpm install --frozen-lockfile` in the clone, and restore the
home: `rm -rf ~/.ultimate && cp -cR ~/.ultimate-pre-v2-<date> ~/.ultimate`. Old builds cannot open a store the
migration upgraded, so restoring the home is required, not optional. Keep the backup until the user says v2 is good.
