/** The first word of the account name, or the email before @ with its first letter capitalised. */
export function accountLabel(name: string | null | undefined, email: string | null | undefined): string {
  const word = name?.trim().split(/\s+/)[0];
  if (word) return word;
  const local = email?.split("@")[0]?.trim() ?? "";
  if (!local) return "";
  return local.charAt(0).toLocaleUpperCase() + local.slice(1);
}

/** The first character of the label, for the circle when there is no picture. */
export function accountInitial(label: string): string {
  const first = [...label][0];
  return first ? first.toLocaleUpperCase() : "";
}

/** A profile picture is used only when it is an https address. */
export function safeAvatarUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
