export function songDisplayTitle(title: string, versionLabel: string | null): string {
  const cleanTitle = title.trim();
  let cleanLabel = versionLabel?.trim() ?? "";
  if (cleanLabel.startsWith("(") && cleanLabel.endsWith(")")) {
    let depth = 0;
    let wrapsEntireLabel = true;
    for (let index = 0; index < cleanLabel.length; index += 1) {
      if (cleanLabel[index] === "(") depth += 1;
      if (cleanLabel[index] === ")") depth -= 1;
      if (depth < 0 || (depth === 0 && index < cleanLabel.length - 1)) {
        wrapsEntireLabel = false;
        break;
      }
    }
    if (wrapsEntireLabel && depth === 0) cleanLabel = cleanLabel.slice(1, -1).trim();
  }
  if (!cleanLabel) return cleanTitle;

  const suffix = `(${cleanLabel})`;
  if (cleanTitle.toLowerCase().endsWith(suffix.toLowerCase())) return cleanTitle;
  return `${cleanTitle} ${suffix}`;
}
