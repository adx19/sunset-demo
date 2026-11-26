const STORAGE_KEY = 'demo-shop.identity';

/** Stable anonymous identity: a UUID persisted in localStorage. */
export function getIdentity(): string {
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}
