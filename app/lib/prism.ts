import Prism from "prismjs";

import "prismjs/components/prism-bash";
import "prismjs/components/prism-css";
import "prismjs/components/prism-diff";
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-json";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-markdown";
import "prismjs/components/prism-powershell";
import "prismjs/components/prism-python";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-yaml";
import "./prism.css";

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: "tsx",
  typescript: "tsx",
  js: "jsx",
  javascript: "jsx",
  sh: "bash",
  shell: "bash",
  yml: "yaml",
  md: "markdown",
  mdx: "markdown",
};

export function highlightCode(code: string, language: string): string {
  const normalized = language.toLowerCase();
  const prismLang = LANGUAGE_ALIASES[normalized] || normalized;
  const grammar = Prism.languages[prismLang] || Prism.languages.markup;
  return Prism.highlight(code, grammar, prismLang);
}
