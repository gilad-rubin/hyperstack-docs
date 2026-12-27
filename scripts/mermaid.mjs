import { render } from "pele";
import { mermaidFences } from "./convert.mjs";

/** What is wrong with a built page's diagrams, given the page as Markdown and the sources its `<blume-mermaid>` elements carry. */
export function mermaidProblems(markdown, sources) {
  const fences = mermaidFences(markdown.replace(/^(?:> ?)+/gm, "")).length;
  const problems = fences === sources.length ? [] : [`${fences} mermaid fences but ${sources.length} diagrams`];
  for (const source of sources)
    try {
      render(source);
    } catch (error) {
      problems.push(`Pele cannot draw "${source.trim().split("\n")[0]}…": ${error.message}`);
    }
  return problems;
}
