import { fileURLToPath } from "node:url";

const isDiagram = (lang, source) => /^(text|plaintext|txt)$/.test(lang) && /[│├└┌]/.test(source);

const markDiagrams = {
  name: "ms-diagram",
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
