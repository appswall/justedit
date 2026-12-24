# Calligraphy fonts

Three original typefaces made by simulating a pen. They are in the app since 24 December 2026 (docs/FONTS.md, "Calligraphy originals").

| Font | Hand | Pen | What it does while you type |
|---|---|---|---|
| Swanloop | Copperplate | Flexible pointed nib, 33 degree slant | Letters join; the join changes after b, o, v and w; words get a lead-in and a closing flick |
| Quillmere | Chancery italic | Broad nib at 42 degrees | Swash capitals turn plain next to another capital; type `~` after a letter for a trailing flourish |
| Ravenpsalm | Blackletter | Broad nib at 40 degrees | Broken textura letters under round capitals with a hairline inside |

One weight each. Same characters as the JustEdit originals (349).

## Files

`dist/<slug>/` holds the finished `woff2`, `woff`, `family.json` and `LICENSE` (and the `ttf`, which git leaves out).

| Source | What |
|---|---|
| `ink.py` | Path language, the two pens, outlines back to curves |
| `copperplate.py`, `chancery.py`, `blackletter.py` | The letters, as pen strokes |
| `signs.py` | Figures, punctuation, signs, accents |
| `build.py` | Spacing, kerning, joining rules, font files (`py -3.13 tools/calligraphy/build.py`, about 15 seconds) |
| `check.py` | Sanitizer, coverage, line box |
| `specimen.py`, `proof.py` | Review sheets |

Needs the packages in `tools/typefoundry/requirements.txt`.

## After a change

1. `py -3.13 tools/calligraphy/build.py`, then `check.py`.
2. `py -3.13 tools/calligraphy/install.py`: files, the shared list, the studio's list and the cards on `/fonts/`. Run it again after
   `tools/typefoundry/build_all.py` or `build_display.py`, which rewrite the shared list without this set.
3. `node scripts/font-name-pics.js`, the build, `node tests/run.js fonts`.

Letter spacing pulls Swanloop's joins apart, as it does with any joined script.
