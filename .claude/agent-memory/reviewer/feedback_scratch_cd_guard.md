---
name: scratch-cd-guard
description: Scratch mutation scripts must abort if cd to the scratch dir fails; an unguarded `cd $S; rm -rf src` deleted the repo's backend src/ on 2026-12-07
metadata:
  type: feedback
---

Never run relative destructive commands after an unguarded `cd`. Write them as `cd "$S" || exit 1` or use absolute paths (`rm -rf "$S/src"`). Check that the scratch dir exists before reusing it.

**Why:** in the 005 T-12 re-review (2026-12-07), the orchestrator had already deleted the scratch dir. The cd failed and the shell stayed at the repo root. `rm -rf src; cp -R web/src src` then deleted the tracked backend `src/MicroCrm.Api` and put web files in its place. Ignored local files there were lost for good.

**How to apply:** for every scratch recipe ([[tz-guard-needs-forks-pool]]), create a fresh dir with `mkdir`, use absolute paths for all file operations, and run `set -e`. If you damage the repo anyway, stop and report BLOCKED. Don't try to repair code as the reviewer.

Permissions note (2026-12-08): `rm -rf` on the session scratch dir is denied, but `unlink` of the `node_modules` symlink works. Unlink first, then report that the dir couldn't be deleted. A scratch copy without the repo's prettier config shows false prettier warnings, and oxlint walks into the symlinked node_modules. Run prettier and lint read-only in the repo instead.

Update (T-13, 2026-12-08): after `unlink` of node_modules, `rm -rf "$S"` on a task-specific subfolder of the scratchpad succeeded. Running the suite with `--maxWorkers=24` plus `yes` CPU burners is a quick way to stress-test for flakes. Store the burner PIDs in a zsh array or kill them one by one, because `kill $pids` with a space-joined string fails in zsh.
