const load = self.fetch.bind(self);

self.fetch = async (...request) => {
  const answer = await load(...request);
  if (!answer.ok || !answer.url.endsWith(".tar.gz")) return answer;
  let bytes = 0;
  const counter = new TransformStream({
    transform(part, flow) {
      bytes += part.length;
      self.postMessage({ event: "progress", bytes });
      flow.enqueue(part);
    },
  });
  return new Response(answer.body.pipeThrough(counter), answer);
};

importScripts(decodeURIComponent(self.location.hash.slice(1)));
