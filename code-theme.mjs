const palettes = {
  light: { background: "#f9fafa", text: "#1c1d1e", comment: "#686d70", string: "#007c1a", punctuation: "#5f6467", keyword: "#ce0020", function: "#1b7299", parameter: "#a85200", constant: "#a85200", inserted: "#007c1a", deleted: "#ce0020" },
  dark: { background: "#222323", text: "#feffff", comment: "#969ca0", string: "#9bd0a1", punctuation: "#ced2d4", keyword: "#f8a8a1", function: "#a6c5d8", parameter: "#e0b891", constant: "#e0b891", inserted: "#9bd0a1", deleted: "#f8a8a1" },
};

const scopes = [
  [["punctuation", "meta.brace", "keyword.operator", "punctuation.separator", "punctuation.accessor"], "punctuation"],
  [["string", "string.quoted", "markup.inline.raw"], "string"],
  [["punctuation.definition.string"], "punctuation"],
  [["comment", "punctuation.definition.comment", "string.quoted.docstring", "string.quoted.docstring punctuation.definition.string"], "comment"],
  [["keyword", "storage", "keyword.control", "keyword.operator.logical", "keyword.operator.expression", "variable.language.this"], "keyword"],
  [["entity.name.function", "support.function", "entity.name.type", "entity.name.class", "support.class", "meta.function-call.generic", "meta.function.decorator entity.name.function", "entity.name.command", "entity.name.tag"], "function"],
  [["variable.parameter", "entity.other.attribute-name", "support.type.property-name", "meta.object-literal.key"], "parameter"],
  [["constant", "support.type", "support.constant", "constant.character.format", "variable.language.special", "constant.character.escape"], "constant"],
  [["markup.inserted", "punctuation.definition.inserted"], "inserted"],
  [["markup.deleted", "punctuation.definition.deleted"], "deleted"],
];

export const codeTheme = (type) => {
  const colors = palettes[type];
  return {
    name: `docs-${type}`,
    type,
    colors: { "editor.background": colors.background, "editor.foreground": colors.text },
    tokenColors: [
      { settings: { foreground: colors.text, background: colors.background } },
      ...scopes.map(([scope, token]) => ({ scope, settings: { foreground: colors[token], fontStyle: "" } })),
    ],
  };
};
