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

1. List the instances: `ps -axo pid,command | grep -E 'bin/ultimate.ts|server/main.ts' | grep -v grep` and each
   one's cwd (`lsof -a -p <pid> -d cwd`). Expect one supervisor and one core per project home under
   `~/.ultimate/projects/`.
2. Note one-shot script automations still waiting (they are dropped by the migration) and let them finish or write
   down what they wait for. Running script processes under `~/.ultimate/automations/` must be killed after the stop.
3. Check no `~/.ultimate/projects/*/pending-chapter.json` exists.
4. Tag the old tip and push the tag: `git tag fork-v1-final origin/main && git push origin fork-v1-final`. Then make
   the new main from the v2 branch, keeping the old history as a parent but the v2 content (`-s ours` keeps the
   checked-out side, so run it on the v2 branch, never on `main`), and push it as a fast-forward:

   ```sh
   git checkout -B v2-cutover <v2 branch tip>
   git merge -s ours -m "Move the fork onto upstream v2" origin/main
   git diff <v2 branch tip> HEAD --stat   # must print nothing
   git push origin v2-cutover:main
   ```

   Do this outside the clone (a worktree), so the running instances do not see it before the cutover.

## Cutover (with the user)

1. The user stops every instance (each `pnpm start` / `ultimate` process, through its own terminal or supervisor).
   Confirm with the `ps` above that none is left, then kill leftover script automation processes
   (`pgrep -fl '.ultimate/automations/'`).
2. Back up the whole home as an APFS clone (instant, little extra disk), into a folder that must not exist yet:
   `B=~/.ultimate-pre-v2-$(date +%F-%H%M); test ! -e $B && cp -cR ~/.ultimate $B`.
3. Switch the clone: `cd <clone> && git checkout main && git pull --ff-only && pnpm install --frozen-lockfile`.
4. Edit `~/.ultimate/settings.json` (show the user the diff):
   - remove deleted extensions from `extensions.enable`/`disable`: `acp`, `antigravity`, `debug`, `dream`, `health`,
     `info`, `notices`, `page-agent`, `phase`, `plan`, `presence`, `questions`, `reel`, `review`,
     `screen-recorder`, `sender`, `share`, `side-chat`, `splash`, `todos`, `video`, `viewers`, `voice`, `voice-live`;
     `mcp` is on by default and can leave `enable`;
   - replace `mcp.servers` with the top-level `mcpServers` (same `url` entries);
   - run reviews on GPT-6.3 Astra in every project, merged into any `modelFamilies` already there:
     `"modelFamilies": { "families": { "review": { "model": "openai-codex/gpt-6.3-astra", "thinking": "high" } } }`.
     `fast` and `tiny` keep their built-in models. Once the first project runs, check that Settings → Models shows
     `review` on `gpt-6.3-astra`.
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
home, setting the v2 one aside rather than deleting it (it holds everything since the cutover: conversations, OAuth
tokens, new secrets, worktrees): `mv ~/.ultimate ~/.ultimate-v2-failed-$(date +%F-%H%M) && cp -cR <backup> ~/.ultimate`.
Old builds cannot open a store the migration upgraded, so restoring the home is required, not optional. Keep the
backup until the user says v2 is good.
