#!/usr/bin/env python3
"""Check that every link from the guide's .mdx into the guide itself lands on a
page, and that every redirect in ``src/redirects.txt`` does too.

Why this exists: the Build Tests workflow crawls the built site with linkcheck,
but a crawler only follows links that are in the server-rendered HTML. A
problem list renders its "Internal Sol" links inside a dropdown that only
mounts in the browser, so the crawl reaches a solution page only through a
focus problem or a link in prose -- most solutions are never visited, and a
dead link inside one goes unnoticed. ``solutions/gold/cf-616D.mdx`` linked
``/gold/faster-hashmap``, which redirects to ``/gold/hashmap``, which 404s,
while Build Tests stayed green. This check reads the source instead, so it
covers every page and runs in seconds.

What counts as a link into the guide, outside fenced code, inline code and
comments:

  * markdown links and images, ``[text](/gold/dsu)``, and reference
    definitions, ``[ref]: /gold/dsu``;
  * ``href``, ``url`` and ``src`` props on JSX elements
    (``<Resource url="/CPH.pdf#page=14">``, ``<video src="/animations/...">``).
    A <Resource> whose source is one of ``moduleSources`` in ResourcesList.tsx
    gets that site's address put in front of a ``url`` not starting with
    http, so such a url is not a path on the guide and is skipped;
  * the paths of the books in src/utils/books.ts, which <Resource> links to
    when given a book as its source and no url;
  * any ``https://usaco.guide/...`` address, including inside code blocks,
    where a reader would copy it;
  * a relative target such as ``plat/hld`` or ``www.example.com``, resolved
    the way the browser would against the page's own address -- almost always
    a missing leading slash or a missing ``https://``.

How an address is resolved, mirroring next.config.ts and src/pages:

  1. A trailing slash is dropped (Next.js answers it with a redirect).
  2. ``src/redirects.txt`` is applied, hop by hop, until no rule matches.
     Next.js matches redirect sources case-insensitively.
  3. The result must then be, case-sensitively, one of:
       - a file under ``public/``;
       - ``/``, or a page under ``src/pages`` without a dynamic segment;
       - ``/<section>``, for the six sections of ``content/ordering.ts``;
       - ``/<section>/<id>``, for a module whose frontmatter id is listed under
         that section in ``content/ordering.ts``;
       - ``/problems/<slug>/solution``, for a problem in a ``.problems.json``
         or ``extraProblems.json`` that has a solution with its uniqueId, with
         the slug built as ``getProblemURL`` in src/models/problem.ts does;
       - ``/problems/<uniqueId>/user-solutions``;
       - anything under a dynamic route without ``getStaticPaths``
         (``/groups/<id>/...``), which renders for any id.
     A page with ``getStaticPaths`` that this script does not know is an
     error, so a new route cannot silently be treated as missing.

Anchors (``#fragment``) on module and solution pages are checked too. rehype-slug
gives each markdown heading its id at compile time, over the whole document --
including every language section, since <CPPSection> and friends are only
hidden in the browser -- with github-slugger applied to the heading's plain
text. So the ids can be rebuilt from the source, duplicates' ``-1`` suffixes
included. (Rebuilt this way, they matched the ids compiled into every module
page and a sample of 60 solution pages on usaco.guide in December 2026.) An
``id="..."`` on a plain HTML element also counts. Two limits:

  * A heading inside a language section is in the page only when the reader
    has picked that language. A link to one is reported only when it names a
    different language with ``?lang=``; without ``?lang=`` it works for some
    readers and is left alone.
  * ``problem-...`` and ``resource-...`` ids (one per problem-list row and
    per <Resource>) are accepted unchecked, as are anchors on other pages
    (``/CPH.pdf#page=``, ``/problems``).

Links to other sites are out of scope; see check_links.py.
"""

from __future__ import annotations

import argparse
import html
import json
import os
import posixpath
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
SOLUTIONS = ROOT / "solutions"
PUBLIC = ROOT / "public"
PAGES = ROOT / "src/pages"
REDIRECTS = ROOT / "src/redirects.txt"
ORDERING = CONTENT / "ordering.ts"
RESOURCES_LIST = ROOT / "src/components/markdown/ResourcesList.tsx"
BOOKS = ROOT / "src/utils/books.ts"
DIV_TO_PROBS = (
	ROOT / "src/components/markdown/ProblemsList/DivisionList/div_to_probs.json"
)

ANNOTATE = bool(os.environ.get("GITHUB_ACTIONS"))

SITE = "https://usaco.guide"

# Files written into public/ by `yarn prebuild` (gitignored, so absent locally
# until a build has run).
GENERATED_PUBLIC = {"/usaco-divisions.json", "/problem-tags.json"}

# The pages with getStaticPaths whose paths Site rebuilds from the content.
STATIC_PATHS = {
	"/[division]",
	"/[division]/[slug]",
	"/problems/[slug]/solution",
	"/problems/[slug]/user-solutions",
}

FENCE = re.compile(r"^[ \t]*(`{3,}|~{3,})")
INLINE_CODE = re.compile(r"(`+)(?:(?!\1).)+?\1")
COMMENTS = re.compile(r"(?:\{/\*|<!--).*?(?:\*/\}|-->)")
COMMENT_START = re.compile(r"\{/\*|<!--")
COMMENT_END = re.compile(r"\*/\}|-->")
MD_LINK = re.compile(r"\]\(\s*(<[^>\n]*>|[^\s)]+(?:\([^\s)]*\)[^\s)]*)*)")
REF_DEF = re.compile(r"^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*(\S+)", re.M)
JSX_PROP = re.compile(r"\b(href|url|src)=\{?\s*([\"'])(.*?)\2")
TAG_START = re.compile(r"<([A-Za-z][\w.]*)")
SOURCE_PROP = re.compile(r"\bsource=\{?\s*([\"'])(.*?)\1")
SITE_URL = re.compile(r"https?://(?:www\.)?usaco\.guide(?![\w.-])[^\s)\"'`<>\]]*")
SCHEME = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]*:")
HEADING = re.compile(r"^[ \t]{0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$")
# An id on a plain HTML element (<div id="...">). Not on components: the id of
# <YouTube id="..."> is a video id.
EXPLICIT_ID = re.compile(r"<[a-z][\w-]*\b[^<>]*?\sid=\{?\s*([\"'])(.*?)\1")
LANG_OPEN = re.compile(r"<(CPPSection|JavaSection|PySection)\b[^>]*?(/?)>")
LANG_CLOSE = re.compile(r"</(CPPSection|JavaSection|PySection)\s*>")
LANG_OF = {"CPPSection": "cpp", "JavaSection": "java", "PySection": "py"}


@dataclass
class Page:
	"""The .mdx behind a module or solution page, with the ids it renders."""

	path: Path
	url: str | None = None
	ids: set[str] = field(default_factory=set)
	# heading id -> the language section it is in
	lang_of_id: dict[str, str] = field(default_factory=dict)


# ---------------------------------------------------------------- slugs


def github_slug(value: str) -> str:
	"""github-slugger's slug(): lowercase, drop everything but letters, marks,
	digits, '_', '-' and ' ' (so "n²" becomes "n"), then turn spaces into
	hyphens. Checked against github-slugger 2.0.0 over every heading and
	problem name in the guide."""
	out = []
	for ch in value.lower():
		if ch in " -_":
			out.append(ch)
		elif ch.isascii():
			if ch.isalnum():
				out.append(ch)
		elif unicodedata.category(ch)[0] in "LM" or unicodedata.category(ch) in {
			"Nd",
			"Nl",
			"Pc",
		}:
			out.append(ch)
	return "".join(out).replace(" ", "-")


class Slugger:
	"""github-slugger's BananaSlug: repeats get -1, -2, ..."""

	def __init__(self) -> None:
		self.occurrences: dict[str, int] = {}

	def slug(self, value: str) -> str:
		original = result = github_slug(value)
		while result in self.occurrences:
			self.occurrences[original] += 1
			result = f"{original}-{self.occurrences[original]}"
		self.occurrences[result] = 0
		return result


def problem_slug(source: str, name: str, unique_id: str) -> str:
	"""getProblemURL in src/models/problem.ts, without the /problems/ prefix."""
	usaco = any(div in source for div in ("Bronze", "Silver", "Gold", "Platinum"))
	if not usaco and source.startswith("20"):
		usaco = any(
			source.endswith(x)
			for x in (
				"December",
				"January",
				"February",
				"US Open",
				"First Contest",
				"Second Contest",
				"Third Contest",
			)
		)
	prefix = unique_id if usaco or source == "CSES" else github_slug(source)
	# JavaScript's String.replace with a string pattern replaces only the first.
	return f"{prefix}-{github_slug(name.replace(' - ', '', 1))}"


# ---------------------------------------------------------------- reading .mdx


def frontmatter_id(text: str) -> str | None:
	match = re.match(r"---\n(.*?)\n---", text, re.S)
	if not match:
		return None
	for line in match.group(1).splitlines():
		m = re.match(r"id:\s*(.*?)\s*$", line)
		if m:
			return m.group(1).strip("'\"")
	return None


def blank(match: re.Match[str]) -> str:
	return re.sub(r"[^\n]", " ", match.group())


def split_code(text: str, keep_inline_code: bool = False) -> tuple[str, str]:
	"""(prose, code): two copies of ``text`` with the same line breaks, one
	with fenced code (and, unless ``keep_inline_code``, inline code) blanked
	and one with everything else blanked. Comments are blanked in both.

	parseMdxFile turns every ``<!--``/``-->`` into ``{/*``/``*/}`` before
	compiling, so a comment opened in prose runs to its end even across a code
	fence (2DRQ.mdx comments out half a fence that way)."""
	prose: list[str] = []
	code: list[str] = []
	fence: str | None = None
	in_comment = False
	for line in text.split("\n"):
		if in_comment:
			end = COMMENT_END.search(line)
			if not end:
				prose.append("")
				code.append("")
				continue
			in_comment = False
			line = " " * end.end() + line[end.end() :]
		match = FENCE.match(line)
		if fence is None and match:
			fence = match.group(1)
			prose.append("")
			code.append("")
		elif fence is not None:
			if (
				match
				and match.group(1)[0] == fence[0]
				and len(match.group(1)) >= len(fence)
				and not line.strip()[len(match.group(1)) :].strip()
			):
				fence = None
				prose.append("")
				code.append("")
			else:
				prose.append("")
				code.append(line)
		else:
			line = COMMENTS.sub(blank, line)
			start = COMMENT_START.search(line)
			if start:
				in_comment = True
				line = line[: start.start()]
			prose.append(line)
			code.append("")
	prose_text = "\n".join(prose)
	# Frontmatter is not rendered.
	fm = re.match(r"---\n.*?\n---", prose_text, re.S)
	if fm:
		prose_text = blank(fm) + prose_text[fm.end() :]
	if not keep_inline_code:
		prose_text = INLINE_CODE.sub(blank, prose_text)
	return prose_text, "\n".join(code)


CODE_OR_MATH = re.compile(r"(`+)(.+?)\1|\$\$(.+?)\$\$|\$(.+?)\$")


def heading_text(raw: str) -> str:
	"""The plain text rehype-slug sees: hast-util-to-string over the heading,
	which keeps text, inline code and math source, and drops MDX expressions
	and tags."""

	def markup(text: str) -> str:
		text = re.sub(r"\{[^{}]*\}", "", text)  # {expressions}
		text = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", text)  # images -> alt
		text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)  # links -> text
		text = re.sub(r"</?[A-Za-z][^>]*>", "", text)  # JSX / HTML tags
		text = re.sub(r"\\([!-/:-@\[-`{-~])", r"\1", text)  # escapes
		text = re.sub(r"(\*\*|__|\*|~~)", "", text)
		text = re.sub(r"(?<!\w)_(?=\S)|(?<=\S)_(?!\w)", "", text)
		return html.unescape(text)

	# Links first: their text may hold inline code ([`next_permutation`](...)).
	raw = re.sub(r"!?\[((?:[^\[\]]|\[[^\]]*\])*)\]\([^)]*\)", r"\1", raw)
	out = []
	last = 0
	for match in CODE_OR_MATH.finditer(raw):
		out.append(markup(raw[last : match.start()]))
		if match.group(2) is not None:
			out.append(
				match.group(2).strip() if match.group(2).strip() else match.group(2)
			)
		else:
			out.append(match.group(3) if match.group(3) is not None else match.group(4))
		last = match.end()
	out.append(markup(raw[last:]))
	return "".join(out).strip()


def read_page(path: Path) -> Page:
	page = Page(path)
	prose, _ = split_code(path.read_text(), keep_inline_code=True)
	slugger = Slugger()
	lang: str | None = None
	for line in prose.split("\n"):
		heading = HEADING.match(line)
		if heading:
			slug = slugger.slug(heading_text(heading.group(2) or ""))
			page.ids.add(slug)
			if lang:
				page.lang_of_id[slug] = lang
		for match in EXPLICIT_ID.finditer(line):
			page.ids.add(match.group(2))
		for match in LANG_OPEN.finditer(line):
			if not match.group(2):
				lang = LANG_OF[match.group(1)]
		if LANG_CLOSE.search(line):
			lang = None
	return page


# ---------------------------------------------------------------- the site


class Site:
	def __init__(self) -> None:
		self.files = {
			"/" + p.relative_to(PUBLIC).as_posix()
			for p in PUBLIC.rglob("*")
			if p.is_file()
		} | GENERATED_PUBLIC
		self.redirects = self.read_redirects()
		self.sections, self.module_section = self.read_ordering()

		self.pages: dict[Path, Page] = {}
		self.by_url: dict[str, Page] = {}
		self.modules: set[str] = set()
		for path in sorted(CONTENT.rglob("*.mdx")):
			page = read_page(path)
			self.pages[path] = page
			module_id = frontmatter_id(path.read_text())
			if module_id in self.module_section:
				page.url = f"/{self.module_section[module_id]}/{module_id}"
				self.modules.add(page.url)
				self.by_url[page.url] = page

		problems = self.read_problems()
		self.problem_ids = set(problems)
		self.solutions: set[str] = set()
		for path in sorted(SOLUTIONS.rglob("*.mdx")):
			page = read_page(path)
			self.pages[path] = page
			solution_id = frontmatter_id(path.read_text())
			if solution_id in problems:
				page.url = f"/problems/{problems[solution_id]}/solution"
				self.solutions.add(page.url)
				self.by_url[page.url] = page

		self.user_solutions = {f"/problems/{i}/user-solutions" for i in problems}
		for division in json.loads(DIV_TO_PROBS.read_text()).values():
			for cpid, *_ in division:
				self.user_solutions.add(f"/problems/usaco-{cpid}/user-solutions")

		self.static_pages, self.patterns = self.read_routes()
		self.module_sources = module_sources()

	@staticmethod
	def read_redirects() -> list[tuple[int, str, str]]:
		rules = []
		for number, line in enumerate(REDIRECTS.read_text().splitlines(), 1):
			if not line.strip() or line.startswith("#"):
				continue
			source, _, target = line.partition("\t")
			rules.append((number, source.strip(), target.strip()))
		return rules

	@staticmethod
	def read_ordering() -> tuple[list[str], dict[str, str]]:
		text = ORDERING.read_text()
		start = text.index("const MODULE_ORDERING")
		body = text[start : text.index("\n};", start)]
		heads = list(re.finditer(r"^  (\w+): \[", body, re.M))
		sections: list[str] = []
		module_section: dict[str, str] = {}
		for i, head in enumerate(heads):
			section = head.group(1)
			sections.append(section)
			end = heads[i + 1].start() if i + 1 < len(heads) else len(body)
			for items in re.finditer(
				r"items:\s*\[(.*?)\]", body[head.end() : end], re.S
			):
				for item in re.finditer(r"'([^']+)'|\"([^\"]+)\"", items.group(1)):
					module_section[item.group(1) or item.group(2)] = section
		return sections, module_section

	@staticmethod
	def read_problems() -> dict[str, str]:
		"""uniqueId -> slug, deduplicated as scripts/index-content.ts does: the
		first listing wins, except that a module's listing beats
		extraProblems.json's."""
		files = sorted(
			p.relative_to(CONTENT).as_posix()
			for p in CONTENT.rglob("*.json")
			if p.name.endswith(".problems.json") or p.name == "extraProblems.json"
		)
		chosen: dict[str, tuple[bool, str]] = {}  # uniqueId -> (is extra, slug)
		for rel in files:
			data = json.loads((CONTENT / rel).read_text())
			extra = data.get("MODULE_ID") == "EXTRA_PROBLEMS"
			for key, problems in data.items():
				if key == "MODULE_ID":
					continue
				for problem in problems:
					uid = problem["uniqueId"]
					slug = problem_slug(problem["source"], problem["name"], uid)
					if uid not in chosen or (chosen[uid][0] and not extra):
						chosen[uid] = (extra, slug)
		return {uid: slug for uid, (_, slug) in chosen.items()}

	def read_routes(self) -> tuple[set[str], list[tuple[re.Pattern[str], str]]]:
		static = {"/"}
		patterns: list[tuple[re.Pattern[str], str]] = []
		for path in PAGES.rglob("*"):
			if path.suffix not in {".tsx", ".ts", ".jsx", ".js", ".mdx", ".md"}:
				continue
			rel = path.relative_to(PAGES).with_suffix("").as_posix()
			parts = [
				p for p in rel.split("/") if not (p.startswith("(") and p.endswith(")"))
			]
			if parts[0] == "api" or parts[-1] in {"_app", "_document", "404", "500"}:
				continue
			if parts[-1] == "index":
				parts = parts[:-1]
			route = "/" + "/".join(parts)
			if "[" not in route:
				static.add(route)
				continue
			if "getStaticPaths" in path.read_text():
				if route not in STATIC_PATHS:
					raise SystemExit(
						f"{path.relative_to(ROOT)} lists its paths with getStaticPaths, "
						"which check_internal_links.py does not know how to read. "
						"Teach it (see STATIC_PATHS) before relying on this check."
					)
				continue
			regex = re.sub(r"\\\[[^/]*?\\\]", "[^/]+", re.escape(route))
			patterns.append((re.compile(f"^{regex}$"), route))
		return static, patterns

	def exists(self, path: str) -> bool:
		if path in self.static_pages or path in self.files:
			return True
		if (
			path in self.modules
			or path in self.solutions
			or path in self.user_solutions
		):
			return True
		if path.count("/") == 1 and path[1:] in self.sections:
			return True
		return any(regex.match(path) for regex, _ in self.patterns)

	def redirect(self, path: str) -> str | None:
		folded = path.lower()
		for _, source, target in self.redirects:
			if source.lower() == folded:
				return target
		return None

	def resolve(self, path: str) -> tuple[str, list[str], str | None]:
		"""(final path, the hops taken, an error or None)."""
		hops: list[str] = []
		seen = set()
		while True:
			if len(path) > 1 and path.endswith("/"):
				path = path.rstrip("/") or "/"
			if path.lower() in seen:
				return path, hops, "redirect loop"
			seen.add(path.lower())
			target = self.redirect(path)
			if target is None:
				break
			hops.append(target)
			path = urlsplit(target).path
		if not self.exists(path):
			return path, hops, "no such page"
		return path, hops, None


# ---------------------------------------------------------------- links


def module_sources() -> set[str]:
	"""The keys of moduleSources in ResourcesList.tsx."""
	text = RESOURCES_LIST.read_text()
	start = text.index("const moduleSources")
	body = text[start : text.index("\n};", start)]
	return {
		m.group(1) or m.group(2)
		for m in re.finditer(r"^  (?:(\w+)|'([^']+)'):", body, re.M)
	}


def links_in(site: Site, path: Path) -> list[tuple[int, str]]:
	"""(line, target) for every link in ``path`` that may point into the site."""
	text = path.read_text()
	prose, code = split_code(text)
	found: list[tuple[int, str]] = []

	def add(source: str, offset: int, target: str) -> None:
		found.append((source.count("\n", 0, offset) + 1, target))

	for match in MD_LINK.finditer(prose):
		add(prose, match.start(1), match.group(1).strip("<>"))
	for match in REF_DEF.finditer(prose):
		add(prose, match.start(1), match.group(1).strip("<>"))
	for match in JSX_PROP.finditer(prose):
		prop, target = match.group(1), match.group(3)
		if prop == "url" and not target.startswith("http"):
			# Titles can hold a "<" ("<bits/stdc++.h>"), so look for the tag by name.
			tag_start = prose.rfind("<Resource", 0, match.start())
			tag = TAG_START.match(prose, tag_start) if tag_start >= 0 else None
			tag_end = prose.find("<Resource", match.end())
			source = SOURCE_PROP.search(
				prose, max(tag_start, 0), tag_end if tag_end >= 0 else len(prose)
			)
			if (
				tag
				and tag.group(1) == "Resource"
				and source
				and source.group(2) in site.module_sources
			):
				continue
		add(prose, match.start(3), target)
	# Site addresses not already caught above as a link target.
	taken = {(line, target) for line, target in found}
	for source in (prose, code):
		for match in SITE_URL.finditer(source):
			item = (
				source.count("\n", 0, match.start()) + 1,
				match.group().rstrip(".,;:"),
			)
			if item not in taken:
				found.append(item)
	return sorted(set(found))


def check_link(site: Site, page: Page, link: str) -> str | None:
	"""Why ``link``, found on ``page``, is broken, or None."""
	target = link = link.strip()
	if not target or target.startswith("{"):
		return None
	site_url = re.match(r"https?://(?:www\.)?usaco\.guide(?=/|$|[?#])", target)
	if site_url:
		target = target[site_url.end() :] or "/"
	elif SCHEME.match(target) or target.startswith("//"):
		return None

	if target.startswith("#"):
		if page.url is None:
			return None
		resolved = page.url + target
	elif target.startswith("/"):
		resolved = target
	else:
		if page.url is None:
			return None
		resolved = urljoin(SITE + page.url, target)[len(SITE) :]

	parts = urlsplit(resolved)
	path = (
		posixpath.normpath(unquote(parts.path)) if parts.path not in ("", "/") else "/"
	)
	if parts.path.endswith("/") and path != "/":
		path += "/"
	final, hops, error = site.resolve(path)
	via = "".join(f" -> {hop}" for hop in hops)
	if error:
		if not target.startswith(("/", "#")) and not site_url:
			return (
				f"{link}: relative, so it opens {resolved}{via}: {error} "
				"(missing leading / or https://?)"
			)
		return f"{link}{via}: {error}"

	fragment = unquote(parts.fragment)
	if not fragment or final not in site.by_url:
		return None
	dest = site.by_url[final]
	if fragment.startswith(("resource-", "problem-")):
		return None
	if fragment not in dest.ids:
		return f"{link}{via}: {final} has no heading or id #{fragment}"
	lang = re.search(r"(?:^|&)lang=(\w+)", parts.query)
	section_lang = dest.lang_of_id.get(fragment)
	if lang and section_lang and lang.group(1) != section_lang:
		return (
			f"{link}{via}: #{fragment} is inside the {section_lang} section, "
			f"so it is not on the page with ?lang={lang.group(1)}"
		)
	return None


def check_redirects(site: Site) -> list[tuple[str, int, str]]:
	errors = []
	rel = REDIRECTS.relative_to(ROOT).as_posix()
	seen: dict[str, tuple[int, str]] = {}
	for number, source, target in site.redirects:
		if source.lower() in seen:
			# An exact repeat is harmless; a different target never applies.
			first, first_target = seen[source.lower()]
			if first_target != target:
				errors.append(
					(
						rel,
						number,
						f"{source} is already redirected to {first_target} on line {first}; "
						"this rule never applies",
					)
				)
			continue
		seen[source.lower()] = (number, target)
		if site.exists(source.rstrip("/") or "/"):
			errors.append(
				(rel, number, f"{source} is a page, which this redirect hides")
			)
		final, hops, error = site.resolve(urlsplit(target).path)
		if error:
			via = "".join(f" -> {hop}" for hop in hops)
			errors.append((rel, number, f"{source} -> {target}{via}: {error}"))
	return errors


def annotate(path: str, line: int, message: str) -> None:
	print(f"::error file={path},line={line},title=Internal link::{message}")


def main() -> int:
	parser = argparse.ArgumentParser(
		description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
	)
	parser.parse_args()

	site = Site()
	findings: list[tuple[str, int, str]] = []
	for path, page in site.pages.items():
		rel = path.relative_to(ROOT).as_posix()
		for line, target in links_in(site, path):
			error = check_link(site, page, target)
			if error:
				findings.append((rel, line, error))
	findings.sort()
	for number, line in enumerate(BOOKS.read_text().splitlines(), 1):
		for match in re.finditer(r"'(/[^']*)'", line):
			_, _, error = site.resolve(match.group(1))
			if error:
				findings.append(
					(
						BOOKS.relative_to(ROOT).as_posix(),
						number,
						f"{match.group(1)}: {error}",
					)
				)
	findings += check_redirects(site)

	for rel, line, message in findings:
		print(f"{rel}:{line}: {message}")
		if ANNOTATE:
			annotate(rel, line, message)
	if findings:
		print(
			f"\n{len(findings)} dead internal link(s) or redirect(s).", file=sys.stderr
		)
	return 1 if findings else 0


if __name__ == "__main__":
	raise SystemExit(main())
