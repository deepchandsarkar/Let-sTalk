/* Identity + settings live only in the browser (no account). */
export function stored(key, make) {
  let v = localStorage.getItem(key);
  if (!v) { v = make(); localStorage.setItem(key, v); }
  return v;
}

export const deviceId = stored('ts-device', () =>
  'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36));

export const friendCode = stored('ts-code', () =>
  'LT-' + Math.random().toString(36).slice(2, 8).toUpperCase());

export function loadFriends() {
  try { return JSON.parse(localStorage.getItem('ts-friends') || '[]'); }
  catch { return []; }
}

export function saveFriend(code) {
  const friends = loadFriends();
  if (code && !friends.includes(code)) friends.push(code);
  localStorage.setItem('ts-friends', JSON.stringify(friends));
  return friends;
}

export async function postForm(url, body) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error('send failed');
}