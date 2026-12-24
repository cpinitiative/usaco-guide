#!/usr/bin/env python3
"""Spell check and repeated-word check over the prose of the guide's .mdx.

1. Spelling, by cspell (configured in ``cspell.json``, run from the repo's own
   node_modules). Only the text a reader sees is checked: front matter, code,
   math, comments, link targets and JSX attributes other than ``title``,
   ``source`` and ``sourceDescription`` are blanked out first. Correct words
   the dictionary lacks -- names, problem titles, CP jargon -- are listed in
   ``.cspell/usaco-guide-words.txt``.

2. Repeated words ("the the", "is is"), case-insensitively, across a line
   break but not across a blank line. Same exclusions as the spell check: the
   patterns are read from ``cspell.json`` so the two cannot drift apart. A
   handful of repeats are meant ("had had"); see ``REPEAT_OK``.

With no paths (or ``--all``) every .mdx under content/ and solutions/ is
checked. ``--sort-words`` sorts the word list in place.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "cspell.json"
WORDS = ROOT / ".cspell" / "usaco-guide-words.txt"
WORDS_REL = WORDS.relative_to(ROOT).as_posix()

ANNOTATE = bool(os.environ.get("GITHUB_ACTIONS"))
# With --warn-only, findings are reported (as warnings on the PR) but never fail.
LEVEL = "error"

# Repeats that are meant, as phrases matched case-insensitively against the
# text: a match inside one of these is skipped. Keep the phrase long enough
# that it cannot also excuse a typo ("that that" alone is usually one).
REPEAT_OK = [
	re.compile(p, re.IGNORECASE)
	for p in (
		r"\bhad had\b",
		# the C++ type, often written in prose without backticks
		r"\blong long\b",
		# solutions/silver/usaco-896.mdx
		r"\bwe know that that mountain\b",
	)
]

# Two copies of one word separated by spaces and at most one line break. Words
# start with a letter so "1 1" in a sample does not count.
REPEAT = re.compile(
	r"\b([A-Za-z][A-Za-z']*)(?:[ \t]+|[ \t]*\n[ \t]*)(\1)\b", re.IGNORECASE
)

CSPELL_LINE = re.compile(r"^(?P<file>.+?):(?P<line>\d+):(?P<col>\d+) - (?P<msg>.*)$")

HOW_TO_FIX_SPELLING = f"""\
How to fix a spelling finding:
  - A typo: fix it in the text.
  - A correct word the dictionary does not know (a name, a problem title,
    CP jargon): add it to {WORDS_REL},
    one word per line, in sorted order (`python py/check_spelling.py
    --sort-words` sorts it). Case does not matter, and the possessive
    ("Kruskal's") comes for free.
"""

HOW_TO_FIX_REPEATS = """\
How to fix a repeated word: delete one copy. If the repeat is meant
("had had"), add the phrase to REPEAT_OK in py/check_spelling.py.
"""


def mdx_files() -> list[Path]:
	return sorted(
		p.relative_to(ROOT)
		for d in ("content", "solutions")
		for p in (ROOT / d).rglob("*.mdx")
	)


def annotate(path: str, line: int, col: int, title: str, message: str) -> None:
	"""Inline annotation on the pull request diff."""
	print(f"::{LEVEL} file={path},line={line},col={col},title={title}::{message}")


def load_config() -> dict:
	# cspell.json allows // comments; this one only ever has whole-line ones.
	text = "\n".join(
		line
		for line in CONFIG.read_text().splitlines()
		if not line.lstrip().startswith("//")
	)
	return json.loads(text)


def ignore_patterns() -> list[re.Pattern[str]]:
	"""cspell's ignoreRegExpList, as Python regexes."""
	patterns = []
	for setting in load_config().get("languageSettings", []):
		for js in setting.get("ignoreRegExpList", []):
			body, _, flags = js[1:].rpartition("/")
			re_flags = 0
			if "i" in flags:
				re_flags |= re.IGNORECASE
			if "m" in flags:
				re_flags |= re.MULTILINE
			if "s" in flags:
				re_flags |= re.DOTALL
			patterns.append(re.compile(body, re_flags))
	return patterns


def prose(text: str, patterns: list[re.Pattern[str]]) -> str:
	"""Blank out what the spell check ignores, keeping offsets and newlines.

	Blanked text becomes a non-space, non-word character, so the words on
	either side of a formula ("the $x$ the") are not adjacent afterwards.
	"""
	keep = list(text)
	for pattern in patterns:
		for m in pattern.finditer(text):
			for i in range(m.start(), m.end()):
				if keep[i] != "\n":
					keep[i] = "\x00"
	return "".join(keep)


def repeated_words(
	path: Path, patterns: list[re.Pattern[str]]
) -> list[tuple[int, int, str]]:
	text = path.read_text(encoding="utf-8")
	masked = prose(text, patterns)
	allowed = [(a.start(), a.end()) for ok in REPEAT_OK for a in ok.finditer(text)]
	found = []
	for m in REPEAT.finditer(masked):
		if any(s <= m.start() and m.end() <= e for s, e in allowed):
			continue
		start = m.start(2)
		line = masked.count("\n", 0, start) + 1
		col = start - (masked.rfind("\n", 0, start) + 1) + 1
		found.append((line, col, f'Repeated word "{m[1]} {m[2]}"'))
	return found


def run_cspell(paths: list[Path], all_files: bool) -> int:
	yarn = shutil.which("yarn")
	if yarn is None:
		print(
			"check_spelling: yarn is not on PATH; run `corepack enable`.",
			file=sys.stderr,
		)
		return -1
	cmd = [yarn, "cspell", "--no-progress", "--no-summary", "--no-must-find-files"]
	cmd += ["--config", str(CONFIG)]
	# With no file arguments cspell checks the "files" globs in cspell.json.
	if not all_files:
		cmd += [str(p) for p in paths]
	proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
	# cspell exits 1 both when it finds unknown words and when it crashes (a
	# broken install, say), so exit 1 with no finding lines is a crash, not a
	# clean run. Treating it as clean would pass every file without checking.
	crashed = proc.returncode == 1 and not any(
		CSPELL_LINE.match(l) for l in proc.stdout.splitlines()
	)
	if proc.returncode not in (0, 1) or crashed:
		sys.stderr.write(proc.stdout + proc.stderr)
		print(
			"check_spelling: cspell did not run; is it installed (`yarn install`)?",
			file=sys.stderr,
		)
		return -1
	count = 0
	for raw in proc.stdout.splitlines():
		m = CSPELL_LINE.match(raw)
		if not m:
			if raw.strip():
				print(raw)
			continue
		count += 1
		file = Path(m["file"])
		rel = file.relative_to(ROOT) if file.is_absolute() else file
		print(f"{rel.as_posix()}:{m['line']}:{m['col']}: {m['msg']}")
		if ANNOTATE:
			annotate(
				rel.as_posix(),
				int(m["line"]),
				int(m["col"]),
				"Spelling",
				f"{m['msg']}. A correct word? Add it to {WORDS_REL}.",
			)
	return count


def sort_words() -> None:
	lines = WORDS.read_text(encoding="utf-8").splitlines()
	header = [l for l in lines if l.startswith("#") or not l.strip()]
	words: dict[str, str] = {}
	for l in lines:
		if l.strip() and not l.startswith("#"):
			words.setdefault(l.strip().casefold(), l.strip())
	words = sorted(words.values(), key=lambda w: (w.casefold(), w))
	WORDS.write_text("\n".join(header + words) + "\n", encoding="utf-8")


def word_list_problems() -> list[str]:
	"""The list must stay sorted and duplicate-free, so merges stay clean."""
	words = [
		l.strip()
		for l in WORDS.read_text(encoding="utf-8").splitlines()
		if l.strip() and not l.startswith("#")
	]
	problems = []
	if words != sorted(words, key=lambda w: (w.casefold(), w)):
		problems.append(f"{WORDS_REL} is not sorted")
	seen = set()
	for w in words:
		if w.casefold() in seen:
			problems.append(f"{WORDS_REL} lists {w!r} twice")
		seen.add(w.casefold())
	if problems:
		problems.append("Run `python py/check_spelling.py --sort-words` to fix.")
	return problems


def main() -> int:
	parser = argparse.ArgumentParser(description=__doc__)
	parser.add_argument("paths", nargs="*", type=Path)
	parser.add_argument("--all", action="store_true", help="check every .mdx")
	parser.add_argument(
		"--sort-words", action="store_true", help=f"sort {WORDS_REL} and exit"
	)
	parser.add_argument(
		"--no-cspell", action="store_true", help="only check repeated words"
	)
	parser.add_argument(
		"--warn-only",
		action="store_true",
		help="report findings as warnings and exit 0 (errors running cspell still fail)",
	)
	args = parser.parse_args()
	global LEVEL
	if args.warn_only:
		LEVEL = "warning"

	if args.sort_words:
		sort_words()
		return 0

	all_files = args.all or not args.paths
	if all_files:
		paths = mdx_files()
	else:
		paths = [
			p
			for p in args.paths
			if p.suffix == ".mdx" and p.parts[0] in ("content", "solutions")
		]
		# A change to the word list or config alone still checks the list.

	failed = False

	problems = word_list_problems()
	for p in problems:
		print(p)
	failed |= bool(problems)

	# A checkout that hasn't run `yarn install` since cspell was added has no
	# cspell. Outside CI, skip it with a note rather than block the commit; CI
	# always installs it, so there a missing or broken cspell still fails.
	installed = (ROOT / "node_modules" / "cspell").is_dir()
	if not args.no_cspell and paths and not installed and not ANNOTATE:
		print(
			"check_spelling: cspell is not installed, so only repeated words were"
			" checked. Run `yarn install` to check spelling too.",
			file=sys.stderr,
		)
	elif not args.no_cspell and paths:
		n = run_cspell(paths, all_files)
		if n < 0:
			return 2
		if n:
			print(f"\n{n} spelling finding(s).\n\n{HOW_TO_FIX_SPELLING}")
			failed = True

	patterns = ignore_patterns()
	repeats = 0
	for path in paths:
		for line, col, message in repeated_words(ROOT / path, patterns):
			rel = path.as_posix()
			print(f"{rel}:{line}:{col}: {message}")
			if ANNOTATE:
				annotate(rel, line, col, "Repeated word", message)
			repeats += 1
	if repeats:
		print(f"\n{repeats} repeated word(s).\n\n{HOW_TO_FIX_REPEATS}")
		failed = True

	return 1 if failed and not args.warn_only else 0


if __name__ == "__main__":
	raise SystemExit(main())
