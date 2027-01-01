import { Platform, StyleSheet, Text } from "react-native";

type TokenType =
  | "comment"
  | "string"
  | "keyword"
  | "boolean"
  | "number"
  | "type"
  | "function"
  | "operator"
  | "plain";

type Token = {
  type: TokenType;
  value: string;
};

// Night Owl palette matching web's prism-react-renderer themes.nightOwl
const TOKEN_COLORS: Record<TokenType, string> = {
  comment: "#637777",
  string: "#ecc48d",
  keyword: "#c792ea",
  boolean: "#ff5874",
  number: "#f78c6c",
  type: "#ffcb8b",
  function: "#82aaff",
  operator: "#7fdbca",
  plain: "#d6deeb",
};

const KEYWORDS = new Set([
  // JS / TS
  "import",
  "export",
  "from",
  "default",
  "const",
  "let",
  "var",
  "function",
  "return",
  "async",
  "await",
  "type",
  "interface",
  "class",
  "extends",
  "implements",
  "constructor",
  "public",
  "private",
  "protected",
  "readonly",
  "static",
  "abstract",
  "enum",
  "namespace",
  "declare",
  "if",
  "else",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "break",
  "continue",
  "try",
  "catch",
  "finally",
  "throw",
  "new",
  "typeof",
  "instanceof",
  "keyof",
  "infer",
  "as",
  "is",
  "in",
  "of",
  "void",
  "never",
  "unknown",
  "any",
  "string",
  "number",
  "boolean",
  "symbol",
  "bigint",
  "object",
  "yield",
  "delete",
  // Python
  "def",
  "elif",
  "pass",
  "with",
  "lambda",
  "raise",
  "except",
  "and",
  "or",
  "not",
  "global",
  "nonlocal",
  // SQL
  "SELECT",
  "FROM",
  "WHERE",
  "JOIN",
  "LEFT",
  "RIGHT",
  "INNER",
  "OUTER",
  "ON",
  "GROUP",
  "ORDER",
  "BY",
  "LIMIT",
  "OFFSET",
  "INSERT",
  "INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "DELETE",
  "CREATE",
  "TABLE",
  "INDEX",
  "DROP",
  "ALTER",
  "AS",
  "AND",
  "OR",
  "NOT",
  "NULL",
  "DISTINCT",
  "HAVING",
  "UNION",
  "select",
  "from",
  "where",
  "join",
  "insert",
  "update",
  "delete",
  "create",
  "table",
  "group",
  "order",
  "by",
  "limit",
  // Go / Rust / Bash
  "fn",
  "pub",
  "mut",
  "struct",
  "impl",
  "trait",
  "match",
  "use",
  "mod",
  "crate",
  "func",
  "package",
  "defer",
  "go",
  "chan",
  "range",
  "then",
  "fi",
  "done",
  "echo",
]);

const BOOLEANS = new Set([
  "true",
  "false",
  "null",
  "undefined",
  "NaN",
  "Infinity",
  "this",
  "super",
  "self",
  "True",
  "False",
  "None",
]);

const TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|--[^\n]*)|(`(?:\\[\s\S]|[^`\\])*`|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')|\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?)\b|\b([A-Za-z_$][A-Za-z0-9_$]*)\b|([=<>!+\-*/%&|^~?:]+|[{}()[\].,;])/g;

function tokenize(code: string, language?: string): Token[] {
  const tokens: Token[] = [];
  const lang = (language ?? "").toLowerCase();
  const hashIsComment = lang === "python" || lang === "py" || lang === "bash" || lang === "sh" || lang === "yaml";
  const dashIsComment = lang === "sql";

  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: "plain", value: code.slice(lastIndex, match.index) });
    }

    const [full, comment, str, num, ident, op] = match;

    if (comment) {
      if (comment.startsWith("#") && !hashIsComment) {
        tokens.push({ type: "operator", value: "#" });
        TOKEN_REGEX.lastIndex = match.index + 1;
        lastIndex = match.index + 1;
        continue;
      }
      if (comment.startsWith("--") && !dashIsComment) {
        tokens.push({ type: "operator", value: "--" });
        TOKEN_REGEX.lastIndex = match.index + 2;
        lastIndex = match.index + 2;
        continue;
      }
      tokens.push({ type: "comment", value: comment });
    } else if (str) {
      tokens.push({ type: "string", value: str });
    } else if (num) {
      tokens.push({ type: "number", value: num });
    } else if (ident) {
      if (BOOLEANS.has(ident)) {
        tokens.push({ type: "boolean", value: ident });
      } else if (KEYWORDS.has(ident)) {
        tokens.push({ type: "keyword", value: ident });
      } else if (code[TOKEN_REGEX.lastIndex] === "(") {
        tokens.push({ type: "function", value: ident });
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(ident)) {
        tokens.push({ type: "type", value: ident });
      } else {
        tokens.push({ type: "plain", value: ident });
      }
    } else if (op) {
      tokens.push({ type: "operator", value: op });
    } else {
      tokens.push({ type: "plain", value: full });
    }

    lastIndex = TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < code.length) {
    tokens.push({ type: "plain", value: code.slice(lastIndex) });
  }

  return tokens;
}

export function HighlightedCode({
  code,
  language,
}: {
  code: string;
  language?: string;
}) {
  const cleaned = code.replace(/^```[a-z0-9_-]*\n?/i, "").replace(/\n?```\s*$/, "");
  const tokens = tokenize(cleaned, language);

  return (
    <Text style={styles.codeText} selectable>
      {tokens.map((token, idx) => (
        <Text
          key={idx}
          style={[
            { color: TOKEN_COLORS[token.type] },
            token.type === "comment" ? styles.italic : undefined,
          ]}
        >
          {token.value}
        </Text>
      ))}
    </Text>
  );
}

const styles = StyleSheet.create({
  codeText: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 12.5,
    lineHeight: 19,
    color: "#d6deeb",
  },
  italic: {
    fontStyle: "italic",
  },
});
