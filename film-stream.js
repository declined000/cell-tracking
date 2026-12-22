// Reconstruct the original MP4 as a seekable HTTP response. Only this film is handled.
const movie = new URL('film/two-teams.mp4', self.location).href;
const size = 31287265, step = 3750000;
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.url === movie && req.method === 'GET') event.respondWith(serve(req.headers.get('range')));
});
function serve(range) {
  let start = 0, end = size - 1;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
    if (!match || !(match[1] || match[2])) return invalid();
    if (!match[1]) start = Math.max(0, size - Number(match[2]));
    else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
    }
    if (start > end) return invalid();
  }
  const headers = {'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':String(end-start+1)};
  if (range) headers['Content-Range'] = 'bytes '+start+'-'+end+'/'+size;
  let cursor = start, cancelled = false;
  const stream = new ReadableStream({
    async pull(controller) {
      const idx = Math.floor(cursor / step), base = idx * step;
      const path = 'film/part-' + String(idx).padStart(2,'0') + '.bin';
      const res = await fetch(new URL(path, self.location));
      if (cancelled) return;
      if (!res.ok) throw Error('Film segment unavailable');
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (cancelled) return;
      if (bytes.length !== Math.min(step, size-base)) throw Error('Incomplete segment');
      const next = Math.min(base + bytes.length, end+1);
      controller.enqueue(bytes.subarray(cursor-base, next-base));
      cursor = next;
      if (cursor > end) controller.close();
    },
    cancel() { cancelled = true; }
  });
  return new Response(stream,{status:range ? 206 : 200,headers});
}
function invalid() {
  return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
}
