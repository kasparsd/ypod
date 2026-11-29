// A fake localStorage and fetch for unit tests.

export function fakeStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
    clear: () => data.clear(),
    data,
  };
}

/** A fetch that answers by URL: a function (url, init) => { status, body } | Error, or an object keyed by URL. */
export function fakeFetch(routes) {
  const calls = [];
  const fn = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    const route = typeof routes === "function" ? routes(url, init) : routes[url];
    if (route === undefined) throw new TypeError(`no route for ${url}`);
    if (route instanceof Error) throw route;
    const { status = 200, body = {} } = route;
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  fn.calls = calls;
  return fn;
}
