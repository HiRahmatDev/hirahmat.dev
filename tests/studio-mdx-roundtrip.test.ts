import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { parseArticleMdx } from "@/app/lib/content/frontmatter";
import { parseMarkdownBlocks } from "@/app/lib/content/markdown";
import {
  hasLossyRoundTrip,
  markdownToTiptapDoc,
  tiptapDocToMarkdown,
  type TiptapDoc,
} from "@/app/lib/studio/mdx-tiptap";

const ARTICLES_DIR = path.join(process.cwd(), "content", "articles");

test("round-trip preserves AST for every existing article in content/articles/", () => {
  const files = fs
    .readdirSync(ARTICLES_DIR)
    .filter((f) => f.endsWith(".mdx"))
    .sort();

  assert.ok(
    files.length >= 14,
    `Expected at least 14 bilingual .mdx articles, found ${files.length}`,
  );

  for (const file of files) {
    const raw = fs.readFileSync(path.join(ARTICLES_DIR, file), "utf8");
    const { body } = parseArticleMdx(raw);
    const originalAst = parseMarkdownBlocks(body);

    const tiptapDoc = markdownToTiptapDoc(body);
    const serialized = tiptapDocToMarkdown(tiptapDoc);
    const roundTrippedAst = parseMarkdownBlocks(serialized);

    assert.deepStrictEqual(
      roundTrippedAst,
      originalAst,
      `AST mismatch after round-trip for ${file}`,
    );
  }
});

test("round-trip preserves headings levels 1, 2, and 3 exactly", () => {
  const md = [
    "# Top Level Heading",
    "",
    "## Second Level *Heading*",
    "",
    "### Third Level `Code` Heading",
  ].join("\n");

  const doc = markdownToTiptapDoc(md);
  const out = tiptapDocToMarkdown(doc);

  assert.equal(out, md);
  assert.deepStrictEqual(parseMarkdownBlocks(out), parseMarkdownBlocks(md));
});

test("round-trip preserves nested bullet and ordered lists", () => {
  const md = [
    "1. First ordered item",
    "  - Nested bullet A",
    "  - Nested bullet B",
    "    1. Deep ordered 1",
    "    2. Deep ordered 2",
    "2. Second ordered item with **bold** and `code`",
  ].join("\n");

  const doc = markdownToTiptapDoc(md);
  const out = tiptapDocToMarkdown(doc);

  assert.deepStrictEqual(parseMarkdownBlocks(out), parseMarkdownBlocks(md));
});

test("round-trip preserves multi-paragraph Callout with icon, color, and inline marks", () => {
  const md = [
    '<Callout icon="💡" color="blue_background">',
    "**Important Note**",
    "",
    "This is ==highlighted== with <Muted>muted copy</Muted> and [a link](https://hirahmat.dev).",
    "",
    "Third paragraph with ***bold italic***.",
    "</Callout>",
  ].join("\n");

  const doc = markdownToTiptapDoc(md);
  const out = tiptapDocToMarkdown(doc);

  assert.deepStrictEqual(parseMarkdownBlocks(out), parseMarkdownBlocks(md));
});

test("round-trip preserves LocalImage with and without maxWidth and escapes attribute quotes", () => {
  const md = [
    '<LocalImage src="/images/mengenal-git.png" alt="Cover diagram" />',
    "",
    '<LocalImage src="/images/screenshot-figma.png" alt="Figma board" maxWidth="408px" />',
  ].join("\n");

  const doc = markdownToTiptapDoc(md);
  const out = tiptapDocToMarkdown(doc);

  assert.equal(out, md);
  assert.deepStrictEqual(parseMarkdownBlocks(out), parseMarkdownBlocks(md));

  // Quote escaping & invalid maxWidth rejection during serialization
  const trickyDoc: TiptapDoc = {
    type: "doc",
    content: [
      {
        type: "localImage",
        attrs: {
          src: "/images/mengenal-git.png",
          alt: 'Click "Next" button\non step 2',
          maxWidth: '408px" onclick="alert(1)',
        },
      },
      {
        type: "callout",
        attrs: {
          icon: '💡"',
          color: 'red_background" onclick="alert(1)',
        },
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Safe body" }],
          },
        ],
      },
    ],
  };

  const safeOut = tiptapDocToMarkdown(trickyDoc);
  assert.ok(safeOut.includes('alt="Click &quot;Next&quot; button on step 2"'));
  assert.ok(!safeOut.includes("onclick="));
  assert.ok(safeOut.includes('color="yellow_background"'));
  const parsed = parseMarkdownBlocks(safeOut);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].type, "local_image");
  assert.equal(parsed[1].type, "callout");
});

test("round-trip preserves Muted, highlight, strike, nested italic+bold, and links with parens", () => {
  const md = [
    'Using ==NextJS ~~15~~ 16== with *“Mau terus **update**.”* and <Muted>*quiet note*</Muted>.',
    "",
    "See [**my code**](https://github.com/HiRahmatDev/hirahmat.dev/blob/main/app/(main)/page.tsx) for details.",
    "",
    "> First quote line",
    "> Second quote line with `inline code`",
    "",
    "---",
    "",
    "```ts",
    "const x = 1;",
    "```",
  ].join("\n");

  const doc = markdownToTiptapDoc(md);
  const out = tiptapDocToMarkdown(doc);

  assert.deepStrictEqual(parseMarkdownBlocks(out), parseMarkdownBlocks(md));
});

test("rejects unsafe XSS URLs in links and images during both parse and serialize", () => {
  const unsafeDoc: TiptapDoc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Bad JS link",
            marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
          },
          { type: "text", text: " and " },
          {
            type: "text",
            text: "Protocol-relative",
            marks: [{ type: "link", attrs: { href: "//evil.com/phish" } }],
          },
        ],
      },
      {
        type: "localImage",
        attrs: {
          src: "javascript:alert(1)",
          alt: "xss",
        },
      },
      {
        type: "localImage",
        attrs: {
          src: "//evil.com/tracker.png",
          alt: "protocol-relative",
        },
      },
    ],
  };

  const out = tiptapDocToMarkdown(unsafeDoc);
  assert.ok(!out.includes("javascript:"));
  assert.ok(!out.includes("//evil.com"));
  assert.ok(!out.includes("<LocalImage"));
  assert.equal(out, "Bad JS link and Protocol-relative");

  // Also ensure unsafe markdown input never creates link marks or localImage nodes
  const parsedUnsafe = markdownToTiptapDoc(
    "[click](javascript:alert(1))\n\n<LocalImage src=\"//evil.com/a.png\" alt=\"x\" />",
  );
  assert.ok(
    parsedUnsafe.content.every((node) => node.type !== "localImage"),
    "Unsafe LocalImage must be dropped during parse",
  );
  const firstPara = parsedUnsafe.content[0];
  assert.ok(
    (firstPara.content ?? []).every(
      (child) => !(child.marks ?? []).some((m) => m.type === "link"),
    ),
    "Unsafe link must not create a link mark during parse",
  );
  const serializedUnsafe = tiptapDocToMarkdown(parsedUnsafe);
  assert.ok(!serializedUnsafe.includes("<LocalImage"));
  const reparsed = parseMarkdownBlocks(serializedUnsafe);
  assert.equal(reparsed.length, 1);
  assert.equal(reparsed[0].type, "paragraph");
  assert.ok(
    reparsed[0].inlines.every((inNode) => inNode.type !== "link"),
    "Reparsed unsafe link text must remain plain text, never a link",
  );
});

test("handles empty document cleanly without spurious output", () => {
  const doc = markdownToTiptapDoc("");
  assert.deepStrictEqual(doc, {
    type: "doc",
    content: [{ type: "paragraph" }],
  });
  assert.equal(tiptapDocToMarkdown(doc), "");
  assert.equal(hasLossyRoundTrip(""), false);
});

test("M1: round-trip preserves variable-length code fences containing inner triple backticks", () => {
  const innerSnippet = [
    "```ts",
    "const greeting = 'hello';",
    "```",
  ].join("\n");

  const doc: TiptapDoc = {
    type: "doc",
    content: [
      {
        type: "codeBlock",
        attrs: { language: "markdown" },
        content: [{ type: "text", text: innerSnippet }],
      },
    ],
  };

  const md = tiptapDocToMarkdown(doc);
  assert.ok(md.startsWith("````markdown\n"), `Expected 4-backtick fence, got:\n${md}`);
  assert.ok(md.endsWith("\n````"), `Expected closing 4-backtick fence, got:\n${md}`);

  const parsed = parseMarkdownBlocks(md);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].type, "code");
  if (parsed[0].type === "code") {
    assert.equal(parsed[0].language, "markdown");
    assert.equal(parsed[0].code, innerSnippet);
  }

  // Round-trip through markdownToTiptapDoc -> tiptapDocToMarkdown
  const roundTripped = tiptapDocToMarkdown(markdownToTiptapDoc(md));
  assert.deepStrictEqual(parseMarkdownBlocks(roundTripped), parsed);
  assert.equal(hasLossyRoundTrip(md), false);
});

test("M2: round-trip preserves quotes, ampersands, and literal &quot; in LocalImage and Callout attributes", () => {
  const doc: TiptapDoc = {
    type: "doc",
    content: [
      {
        type: "localImage",
        attrs: {
          src: "/images/mengenal-git.png",
          alt: 'Click "Next" & keep literal &quot; intact',
          maxWidth: "408px",
        },
      },
      {
        type: "callout",
        attrs: {
          icon: 'A&B "💡" &quot;',
          color: "blue_background",
        },
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Inside callout" }],
          },
        ],
      },
    ],
  };

  const md = tiptapDocToMarkdown(doc);
  assert.ok(
    md.includes('alt="Click &quot;Next&quot; &amp; keep literal &amp;quot; intact"'),
  );
  assert.ok(md.includes('icon="A&amp;B &quot;💡&quot; &amp;quot;"'));

  const parsed = parseMarkdownBlocks(md);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].type, "local_image");
  if (parsed[0].type === "local_image") {
    assert.equal(
      parsed[0].alt,
      'Click "Next" & keep literal &quot; intact',
    );
  }
  assert.equal(parsed[1].type, "callout");
  if (parsed[1].type === "callout") {
    assert.equal(parsed[1].icon, 'A&B "💡" &quot;');
  }

  // Second round-trip remains identical
  const roundTripped = tiptapDocToMarkdown(markdownToTiptapDoc(md));
  assert.equal(roundTripped, md);
  assert.deepStrictEqual(parseMarkdownBlocks(roundTripped), parsed);
});

test("M3: hasLossyRoundTrip is false on all existing articles and true on unsupported/dropped syntax", () => {
  const files = fs
    .readdirSync(ARTICLES_DIR)
    .filter((f) => f.endsWith(".mdx"))
    .sort();

  for (const file of files) {
    const raw = fs.readFileSync(path.join(ARTICLES_DIR, file), "utf8");
    const { body } = parseArticleMdx(raw);
    assert.equal(
      hasLossyRoundTrip(body),
      false,
      `Expected lossless round-trip for ${file}`,
    );
  }

  // Unsafe LocalImage dropped during parse
  assert.equal(
    hasLossyRoundTrip('<LocalImage src="//evil.com/x.png" alt="tracker" />'),
    true,
  );
  // Unsafe Markdown link
  assert.equal(
    hasLossyRoundTrip("Read [this](javascript:alert(1)) now."),
    true,
  );
  // Unsupported raw MDX component block
  assert.equal(
    hasLossyRoundTrip('<CustomWidget theme="dark" />\n\nNormal text.'),
    true,
  );

  // Heading level clamping (out-of-range levels clamp safely into 1..3)
  const clampedMd = tiptapDocToMarkdown({
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 0 },
        content: [{ type: "text", text: "Clamped Low" }],
      },
      {
        type: "heading",
        attrs: { level: 6 },
        content: [{ type: "text", text: "Clamped High" }],
      },
    ],
  });
  assert.equal(clampedMd, "# Clamped Low\n\n### Clamped High");
});
