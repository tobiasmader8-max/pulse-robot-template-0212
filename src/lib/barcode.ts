const checksumOk = (code: string) => {
  const digits = [...code].map(Number);
  const check = digits.pop();
  const total = digits.reverse().reduce((a, d, i) => a + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (total % 10)) % 10 === check;
};

/** UPC-E (8 Ziffern inkl. Zahlensystem und Prüfziffer) in UPC-A ausschreiben. */
export function expandUPCE(e: string) {
  const [n, a, b, c, d, f, last, check] = e;
  const body =
    last <= "2" ? `${a}${b}${last}0000${c}${d}${f}`
    : last === "3" ? `${a}${b}${c}00000${d}${f}`
    : last === "4" ? `${a}${b}${c}${d}00000${f}`
    : `${a}${b}${c}${d}${f}0000${last}`;
  return n + body + check;
}

/** Liefert die GTIN-13 bzw. EAN-8, oder undefined bei falscher Länge oder Prüfziffer. */
export function normalizeBarcode(raw: string, format?: string): string | undefined {
  let code = raw.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(code)) return undefined;
  if (code.length === 8) {
    if (format !== "upc_e" && checksumOk(code)) return code;
    if (format === "ean_8" || !/^[01]/.test(code)) return undefined;
    code = expandUPCE(code);
  }
  if (code.length === 14 && code.startsWith("0")) code = code.slice(1);
  if (code.length === 12) code = `0${code}`;
  return code.length === 13 && checksumOk(code) ? code : undefined;
}

export const sameGtin = (a: string, b: string) => a.replace(/^0+/, "") === b.replace(/^0+/, "");
