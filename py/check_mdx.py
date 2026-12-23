#!/usr/bin/env python3
"""Textual checks over the .mdx under ``content/`` and ``solutions/``.

Rules the compiler cannot express and a reviewer keeps having to apply by eye.
All are scoped by fenced code block, because all are noise without it.

1. Links into the guide are relative. ``Adding_Solution.mdx`` asks for
   ``/silver/binary-search`` over ``https://usaco.guide/silver/binary-search``,
   and an absolute one bounces the reader off a preview deployment back to the
   live site mid-page -- exactly where a reviewer clicks.

   Only markdown links outside code fences are flagged. Inside a fence the URL
   is usually in a comment that someone may paste into an editor, where a
   relative path means nothing, and the rule's own statement quotes the
   absolute form as its bad example.

2. ``cout.tie(...)`` does not appear in C++ snippets. ``Adding_Solution.mdx``
   bans it as code that does nothing, since ``cout`` is not tied to anything.

   Only inside a ```cpp fence: the ban's own wording and the Fast_IO warning
   explaining it both name the call in prose, and neither is a violation.

3. Operator names and Greek letters in math keep their backslash. KaTeX sets
   ``$min(a, b)$`` as the italic letters m, i, n rather than as ``\\min``, and
   renders it without complaint, so nothing else catches it. #6587 swept the
   tree for these and still missed a ``$sigma = 26$``.

   Only inside ``$...$`` and ``$$...$$`` outside code fences and inline code,
   and not in the argument of ``\\text``, ``\\texttt``, ``\\operatorname`` and
   the like, where the word is meant literally (``$\\texttt{max}_1$``). A name
   only counts on its own, so ``\\min``, ``\\argmin``, ``minCost`` and
   ``left\\_sum`` all pass. Names that double as variable names -- ``sum``,
   ``sec``, ``sh`` -- are not checked at all.

4. Big O is written ``\\mathcal{O}`` (or ``\\mathcal O``), as the guide does in
   all but a handful of its ~2000 uses; a bare ``O(n)`` sets a plain italic O.
   So is ``\\mathcal{O(n)}``, which sets the whole argument in the calligraphic
   font. Same scope as rule 3. The contributor guide's demo quiz, which shows
   the bare form on purpose, is exempt.

5. ``CodeSnip`` markers in ```cpp, ```java and ```py fences are well formed.
   The rules mirror the two places that read them, rather than any spec:

   - ``src/mdx-plugins/rehype-snippets.js`` replaces a line containing
     ``CodeSnip{Name}`` (not ``BeginCodeSnip``/``EndCodeSnip``) with the
     snippet ``Name`` from its ``replacements`` table, which then arrives with
     its own ``//BeginCodeSnip{Name}`` ... ``//EndCodeSnip``. A name not in the
     table is left as a stray comment, and the snippet the author meant is
     missing.
   - ``CodeBlock.tsx`` then collapses a line matching ``BeginCodeSnip{...}``
     through the next line containing ``EndCodeSnip`` (the End takes no name).
     Snippets do not nest: a Begin inside an open snippet is ordinary text, and
     the first End closes the outer snippet. A Begin with no End after it in
     the block collapses nothing and shows as a stray comment -- and where a
     lone ``BeginCodeSnip{Kattio}`` was written for ``CodeSnip{Kattio}``, the
     Kattio class is never inserted and the program does not compile. An End
     with nothing open also shows as a stray comment.

   Fences in any other language are left alone: CodeBlock renders them
   verbatim, which ``Working_MDX.mdx`` relies on to show the markers' source.
"""

from __future__ import annotations

import argparse
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ANNOTATE = bool(os.environ.get("GITHUB_ACTIONS"))

FENCE = re.compile(r"^\s*```(\w*)")
# A markdown link whose target is the guide's own origin.
ABSOLUTE_LINK = re.compile(r"\]\(\s*(https?://(?:www\.)?usaco\.guide(/[^)\s]*)?)\s*\)")
# Any spelling: the one in the tree was cout.tie(0), not cout.tie(nullptr).
COUT_TIE = re.compile(r"\bcout\s*\.\s*tie\s*\(")

INLINE_CODE = re.compile(r"`[^`\n]*`")
# Math as remark-math pairs it: $$...$$ may span lines, and $...$ may wrap
# within a paragraph but not across a blank line.
MATH = re.compile(r"\$\$(.+?)\$\$|\$((?:[^$\n]|\n(?![ \t]*\n))+?)\$", re.S)
# Arguments set as text, where a word like "max" is meant literally.
TEXT_ARG = re.compile(
	r"\\(?:text[a-z]*|math(?:rm|tt|it|bf|sf)|operatorname\*?|mbox)\s*"
	r"\{(?:[^{}]|\{[^{}]*\})*\}"
)
BARE_NAMES = {
	**dict.fromkeys(
		"arg argmax argmin cos deg det dim exp gcd ker lg lim ln log max min "
		"sin sup tan "
		"alpha beta gamma Gamma delta Delta epsilon varepsilon zeta eta theta "
		"Theta iota kappa lambda Lambda mu nu xi Xi pi Pi rho sigma Sigma tau "
		"upsilon phi varphi Phi chi psi Psi omega Omega infty".split()
	),
	"inf": r"\infty (or \inf, for an infimum)",
	"lcm": r"\operatorname{lcm}, since KaTeX has no \lcm",
	"mod": r"\bmod, or \pmod{...}",
}
# Not preceded by a backslash or an identifier character, and not followed by a
# letter, digit or \_ -- so \min, \argmin, minCost and left\_sum all pass, while
# max_i (a subscript) does not.
BARE_NAME = re.compile(
	r"(?<![\\\w])("
	+ "|".join(sorted(BARE_NAMES, key=len, reverse=True))
	+ r")(?![A-Za-z0-9]|\\_)"
)
# Rule 4. \mathcal{O is blanked before looking for a bare O(, so the O of a
# correct \mathcal O(n) is not reported, nor a \mathcal{O(n)} twice.
MATHCAL_O = re.compile(r"\\mathcal\s*\{?\s*O")
MATHCAL_O_WRAPPED = re.compile(r"\\mathcal\s*\{\s*O\s*\(")
BARE_O = re.compile(r"(?<![\\\w])O\s*\(")
# Working_MDX's demo quiz marks $O(\log n)$ wrong for this very reason, and
# renders a quiz whose source it quotes verbatim.
BIG_O_EXEMPT = {"content/1_General/Working_MDX.mdx"}

# Rule 5. Begin and End are matched as CodeBlock.tsx matches them, and a bare
# marker as rehype-snippets.js does (without the lookbehinds it needs only to
# skip a snippet it has already expanded).
SNIPPET_LANGUAGES = {"cpp", "java", "py", "python"}
BEGIN_SNIP = re.compile(r"BeginCodeSnip\{(.*?)\}")
END_SNIP = re.compile(r"EndCodeSnip")
BARE_SNIP = re.compile(r"(?<!Begin)(?<!End)CodeSnip\{(.*?)\}")
# The table lives in code-snips.js, which rehype-snippets.js and the snippet
# checker both import; older trees keep it in rehype-snippets.js itself.
SNIPPETS_JS = [
	ROOT / "src/mdx-plugins/code-snips.js",
	ROOT / "src/mdx-plugins/rehype-snippets.js",
]


def snippet_names() -> set[str]:
	"""The keys of the ``replacements`` table the site expands CodeSnip markers from."""
	for path in SNIPPETS_JS:
		if not path.exists():
			continue
		table = re.search(r"const replacements = \{(.*?)\n\};", path.read_text(), re.S)
		names = (
			set(re.findall(r"^\s*(\w+):\s*`", table.group(1), re.M)) if table else set()
		)
		if names:
			return names
	raise SystemExit(
		"could not read the replacements table in "
		+ " or ".join(str(p.relative_to(ROOT)) for p in SNIPPETS_JS)
	)


SNIPPET_NAMES: set[str] = set()


def mdx_files() -> list[Path]:
	return sorted(
		list((ROOT / "content").rglob("*.mdx"))
		+ list((ROOT / "solutions").rglob("*.mdx"))
	)


def annotate(path: str, line: int, message: str) -> None:
	# A newline would end the workflow command, so keep the message on one line.
	print(f"::error file={path},line={line},title=MDX check::{message}")


def blank(match: re.Match[str]) -> str:
	return " " * len(match.group())


def math_bodies(prose: str):
	"""Each math span in ``prose`` (the file with code blanked out, lines intact),
	as its offset and its contents with \text-like arguments blanked."""
	for math in MATH.finditer(prose.replace("\\$", "  ")):
		group = 1 if math.group(1) is not None else 2
		yield math.start(group), TEXT_ARG.sub(blank, math.group(group))


def bare_names(prose: str) -> list[tuple[int, str]]:
	"""Rule 3."""
	errors: list[tuple[int, str]] = []
	for start, body in math_bodies(prose):
		for name in BARE_NAME.finditer(body):
			word = name.group(1)
			line = prose.count("\n", 0, start + name.start()) + 1
			fix = BARE_NAMES[word] or "\\" + word
			errors.append(
				(line, f"{word} in math renders as italic letters; write {fix}")
			)
	return errors


def bare_big_o(prose: str) -> list[tuple[int, str]]:
	"""Rule 4."""
	errors: list[tuple[int, str]] = []
	for start, body in math_bodies(prose):
		for match in MATHCAL_O_WRAPPED.finditer(body):
			line = prose.count("\n", 0, start + match.start()) + 1
			errors.append(
				(
					line,
					r"\mathcal{O(...)} sets the argument in calligraphic too; write \mathcal{O}(...)",
				)
			)
		for match in BARE_O.finditer(MATHCAL_O.sub(blank, body)):
			line = prose.count("\n", 0, start + match.start()) + 1
			errors.append(
				(line, r"a bare O( sets a plain italic O; write \mathcal{O}(")
			)
	return errors


def lone_begin(name: str) -> str:
	if name in SNIPPET_NAMES:
		return (
			f"lone BeginCodeSnip{{{name}}} with no EndCodeSnip after it: "
			f"did you mean // CodeSnip{{{name}}}, which inserts the {name} snippet?"
		)
	return (
		f"BeginCodeSnip{{{name}}} has no EndCodeSnip after it in this code block, "
		"so nothing is collapsed and the marker shows as a comment; "
		"add // EndCodeSnip after the snippet"
	)


def code_snips(block: list[tuple[int, str]]) -> list[tuple[int, str]]:
	"""Rule 5, over one fenced block's numbered lines."""
	errors: list[tuple[int, str]] = []
	open_at: tuple[int, str] | None = None  # the open snippet's line and name
	for number, line in block:
		begin = BEGIN_SNIP.search(line)
		bare = BARE_SNIP.search(line)
		if open_at is None:
			if begin:
				open_at = (number, begin.group(1))
			elif END_SNIP.search(line):
				errors.append(
					(
						number,
						"EndCodeSnip with no BeginCodeSnip{...} open before it; "
						"remove it, or add // BeginCodeSnip{Title} where the snippet starts",
					)
				)
			elif bare and bare.group(1) not in SNIPPET_NAMES:
				name = bare.group(1)
				known = ", ".join(f"CodeSnip{{{n}}}" for n in sorted(SNIPPET_NAMES))
				errors.append(
					(
						number,
						f"CodeSnip{{{name}}} is not a snippet rehype-snippets.js knows "
						f"(only {known}) and shows as a stray comment; "
						f"did you mean // BeginCodeSnip{{{name}}}, closed by // EndCodeSnip?",
					)
				)
		elif END_SNIP.search(line):
			open_at = None
		elif begin or bare:
			inner = (
				f"BeginCodeSnip{{{begin.group(1)}}}"
				if begin
				else f"CodeSnip{{{bare.group(1)}}}"
			)
			outer_line, outer = open_at
			hint = (
				f"; did you mean // CodeSnip{{{outer}}} there?"
				if outer in SNIPPET_NAMES
				else f"; end BeginCodeSnip{{{outer}}} with // EndCodeSnip before this line"
			)
			errors.append(
				(
					number,
					f"{inner} inside BeginCodeSnip{{{outer}}} from line {outer_line}: "
					"snippets do not nest, so the first EndCodeSnip closes the outer "
					f"one{hint}",
				)
			)
	if open_at is not None:
		errors.append((open_at[0], lone_begin(open_at[1])))
	return errors


def check_file(path: Path) -> list[tuple[int, str]]:
	errors: list[tuple[int, str]] = []
	language: str | None = None  # the open fence's language, None outside a fence
	prose: list[str] = []  # the file with fences blanked, for rules 3 and 4
	block: list[tuple[int, str]] = []  # the open fence's lines, for rule 5

	for number, line in enumerate(path.read_text().splitlines(), 1):
		fence = FENCE.match(line)
		prose.append(
			INLINE_CODE.sub(blank, line) if language is None and not fence else ""
		)
		if fence:
			if language in SNIPPET_LANGUAGES:
				errors += code_snips(block)
			block = []
			language = fence.group(1) if language is None else None
			continue
		if language is not None:
			block.append((number, line))

		if language is None:
			for match in ABSOLUTE_LINK.finditer(line):
				target = match.group(2) or "/"
				errors.append(
					(number, f"link to {match.group(1)} should be relative: {target}")
				)
		elif language == "cpp" and COUT_TIE.search(line):
			errors.append(
				(
					number,
					"cout.tie(...) does nothing, since cout is not tied to anything; "
					"see /general/fast-io#cintienullptr",
				)
			)

	errors += bare_names("\n".join(prose))
	if path.resolve().relative_to(ROOT).as_posix() not in BIG_O_EXEMPT:
		errors += bare_big_o("\n".join(prose))
	return sorted(errors, key=lambda error: error[0])


def main() -> int:
	parser = argparse.ArgumentParser(description=__doc__)
	parser.add_argument("paths", nargs="*", type=Path)
	parser.add_argument("--all", action="store_true", help="check every .mdx")
	args = parser.parse_args()
	SNIPPET_NAMES.update(snippet_names())

	if args.all or not args.paths:
		paths = mdx_files()
	else:
		paths = [p for p in args.paths if p.suffix == ".mdx"]

	failed = 0
	for path in paths:
		for line, message in check_file(path):
			rel = path.relative_to(ROOT) if path.is_absolute() else path
			print(f"{rel}:{line}: {message}")
			if ANNOTATE:
				annotate(str(rel), line, message)
			failed += 1

	if failed:
		print(f"\n{failed} finding(s) in .mdx files.", file=sys.stderr)
	return 1 if failed else 0


if __name__ == "__main__":
	raise SystemExit(main())
