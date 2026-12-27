import { fileURLToPath } from "node:url";

const isDiagram = (lang, source) => /^(text|plaintext|txt)$/.test(lang) && /[│├└┌]/.test(source);

export function alignRightEdge(source) {
  const lines = source.split("\n");
  const width = lines.find((line) => /^┌─+┐$/.test(line))?.length;
  if (!width) return source;
  return lines
    .map((line) => {
      const gap = width - line.length;
      return /^│.*│$/.test(line) && gap >= 1 && gap <= 3 ? `${line.slice(0, -1)}${" ".repeat(gap)}│` : line;
    })
    .join("\n");
}

const markDiagrams = {
  name: "ms-diagram",
  preprocess(source, { lang }) {
    return isDiagram(lang, source) ? alignRightEdge(source) : source;
  },
  pre(node) {
    if (!isDiagram(this.options.lang, this.source)) return;
    const columns = Math.max(...this.source.split("\n").map((line) => line.length));
    node.properties["data-ms-diagram"] = "";
    node.properties.style = `${node.properties.style ?? ""};--ms-columns:${columns}`;
  },
};

export const diagrams = {
  name: "ms-diagram",
  hooks: {
    "astro:config:setup": ({ injectScript, updateConfig }) => {
      updateConfig({ markdown: { shikiConfig: { transformers: [markDiagrams] } } });
      injectScript("page-ssr", `import ${JSON.stringify(fileURLToPath(new URL("./fonts/docs-symbols.css", import.meta.url)))};`);
    },
  },
};
