/** Show legacy rich text as editable plain text, without modifying stored content. */
export function productEditText(value: string) {
  if (!/<\/?[a-z][^>]*>/i.test(value)) return value;
  return value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (entity, code: string) => {
      const point = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code);
      return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : entity;
    })
    .replace(/&(nbsp|amp|quot|apos|lt|gt);/gi, (_entity, name: string) => ({ nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" }[name.toLowerCase()] || ""))
    .replace(/\n{3,}/g, "\n\n").trim();
}
