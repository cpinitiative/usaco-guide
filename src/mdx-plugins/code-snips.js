/**
 * Code that pages leave out and the site puts back. A line holding
 * `CodeSnip{Name}` -- usually as a comment, `// CodeSnip{Kattio}` -- is
 * replaced by the snippet of that name, indented like the marker, and the
 * snippet's own BeginCodeSnip/EndCodeSnip markers make it collapse.
 *
 * Shared by the rehype plugin that renders pages and by
 * scripts/check-code-snippets.ts, so the checker compiles exactly what readers
 * see. Keep this file free of imports: the checker loads it directly.
 */

export const replacements = {
  Kattio: `//BeginCodeSnip{Kattio}
static class Kattio extends PrintWriter {
\tprivate BufferedReader r;
\tprivate StringTokenizer st;
\t// standard input
\tpublic Kattio() { this(System.in, System.out); }
\tpublic Kattio(InputStream i, OutputStream o) {
\t\tsuper(o);
\t\tr = new BufferedReader(new InputStreamReader(i));
\t}
\t// USACO-style file input
\tpublic Kattio(String problemName) throws IOException {
\t\tsuper(problemName + ".out");
\t\tr = new BufferedReader(new FileReader(problemName + ".in"));
\t}
\t// returns null if no more input
\tpublic String next() {
\t\ttry {
\t\t\twhile (st == null || !st.hasMoreTokens())
\t\t\t\tst = new StringTokenizer(r.readLine());
\t\t\treturn st.nextToken();
\t\t} catch (Exception e) { }
\t\treturn null;
\t}
\tpublic int nextInt() { return Integer.parseInt(next()); }
\tpublic double nextDouble() { return Double.parseDouble(next()); }
\tpublic long nextLong() { return Long.parseLong(next()); }
}
//EndCodeSnip`,
};

/**
 * Expands every CodeSnip marker in `code`. `origin[i]` is the index, in the
 * original lines, of the line that produced output line `i`, so that a
 * compiler's line numbers can be mapped back to the page.
 */
export function expandCodeSnips(code) {
  const lines = [];
  const origin = [];
  code.split('\n').forEach((line, at) => {
    for (const key of Object.keys(replacements)) {
      const results = line.match(
        // The lookbehinds keep an already-expanded block's own
        // BeginCodeSnip{...} marker from being expanded a second time.
        new RegExp(`^(\\s*).*?((?<!Begin)(?<!End)CodeSnip\\{${key}\\})`)
      );
      if (results) {
        for (const snippetLine of replacements[key].split('\n')) {
          lines.push(`${results[1]}${snippetLine}`);
          origin.push(at);
        }
        return;
      }
    }
    lines.push(line);
    origin.push(at);
  });
  return { code: lines.join('\n'), origin };
}
