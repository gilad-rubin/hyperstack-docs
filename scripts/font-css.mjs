import postcss from "postcss";

const dottedWeight = /(@font-face\s*\{[^}]*?font-weight:\s*\d+)\.\.(\d+)/g;

export const rewriteWeightRanges = (text) => text.replace(dottedWeight, "$1 $2");

const isWeight = (value) => /^(normal|bold)$/.test(value) || (Number(value) >= 1 && Number(value) <= 1000);

const isWeightDescriptor = (value) => {
  const weights = value.trim().split(/\s+/);
  return value.trim() === "auto" || (weights.length <= 2 && weights.every(isWeight));
};

export function fontCssProblems(css) {
  const problems = [];
  postcss.parse(css).walkDecls(/^font-(weight|optical-sizing)$/i, ({ parent, prop, value }) => {
    if (prop.toLowerCase() === "font-optical-sizing") {
      if (/^none\b/i.test(value.trim())) problems.push(`${parent.selector ?? parent.name} { ${prop}: ${value} }`);
    } else if (parent.type === "atrule" && parent.name.toLowerCase() === "font-face" && !isWeightDescriptor(value.toLowerCase())) {
      const family = parent.nodes.find((node) => node.prop?.toLowerCase() === "font-family")?.value;
      problems.push(`@font-face ${family} { ${prop}: ${value} }`);
    }
  });
  return problems;
}
