export const COMMON_EMAIL_DOMAINS = [
  '@gmail.com',
  '@hotmail.com',
  '@outlook.com',
  '@yahoo.com',
  '@icloud.com',
  '@live.com',
] as const;

/**
 * Si aún no hay @, añade el dominio al final.
 * Si ya hay @, sustituye desde @ por el dominio elegido (misma parte local).
 */
export function mergeEmailDomain(current: string, domainWithAt: string): string {
  const at = current.indexOf('@');
  if (at === -1) {
    return `${current.trimEnd()}${domainWithAt}`;
  }
  const local = current.slice(0, at);
  return `${local}${domainWithAt}`;
}
