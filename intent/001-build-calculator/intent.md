# 001: Build calculator

Status: proposed. Originator: maintainer. Product owner: maintainer.

## Problem

League players want to know what a build actually does: how much damage per auto, how fast they kill a target, what their stats end up being. Existing calculators (for example LoL Math) answer this but ask for a lot of input across busy screens. Most players give up and copy a build without understanding it.

## Proposed outcome

On one screen, a player picks a champion, a level, up to 6 items and a target (squishy, bruiser, tank or custom). They see their final stats, damage per auto (non-crit, crit, expected), DPS, time to kill and total gold, updating instantly with every change. Each number explains its formula on hover or focus. It works the same on mobile.

## Affected users and systems

- Users: League players, starting with the maintainer.
- Systems: the delta static site, the per-patch game data file (from Data Dragon + CommunityDragon).

## Constraints

- Static data only. No Riot API key, no backend.
- Numbers must match the game: formulas cited, evals from Practice Tool readings.
- Simple-UX rules: one screen, no Calculate button, at most one click to change any input.
- v1 covers champion and item stats only. The UI says passives and abilities are coming.

## Open questions

- Target preset values.
- Display rounding rules.
