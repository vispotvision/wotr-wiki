// The table tools' engine, reached through one door: a request in, an answer out, both JSON.
//
// The engine is wotr_tools.wasm beside this file, built from rust/tools: four exports, no imports.
// A tool opens its door once, then asks it as often as it likes, and every answer comes back at
// once. The engine holds every rule, figure and word of the rules; a tool only draws what it says.
// Baked data, read from the public wiki when the site builds, is data/<name>.json beside this file.
// Nothing here loads from another host. The underscore in this file's name keeps the site from
// ever taking it for a tool.

const HERE = import.meta.url;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

let loading = null;

function engine() {
  if (!loading) {
    loading = load().catch((e) => {
      loading = null; // the next tool to mount tries again
      throw e;
    });
  }
  return loading;
}

async function load() {
  const res = await fetch(new URL("wotr_tools.wasm", HERE));
  if (!res.ok) throw new Error(`wotr_tools.wasm: ${res.status}`);
  const wasm = (res.headers.get("content-type") || "").split(";")[0].trim() === "application/wasm";
  const { instance } = wasm && WebAssembly.instantiateStreaming
    ? await WebAssembly.instantiateStreaming(res, {})
    : await WebAssembly.instantiate(await res.arrayBuffer(), {});
  return instance.exports;
}

// one request: written into the engine's memory, answered, read back
function ask(x, request) {
  const bytes = encoder.encode(JSON.stringify(request));
  const at = x.wotr_alloc(bytes.length);
  new Uint8Array(x.memory.buffer, at, bytes.length).set(bytes);
  const n = x.wotr_call(at, bytes.length);
  const answer = JSON.parse(decoder.decode(new Uint8Array(x.memory.buffer, x.wotr_out_ptr(), n)));
  if (!answer.ok) throw new Error(answer.error);
  return answer.out;
}

/**
 * A tool's door, once the engine has loaded: `door(op, input)` returns the engine's answer, or
 * throws an Error whose message is the engine's own words. `data` is the tool's baked data, sent
 * with every request; most tools leave it out.
 */
export async function open(tool, data = null) {
  const x = await engine();
  return (op, input = {}) => ask(x, { tool, op, input, data });
}

/** A tool's baked data, data/<name>.json beside this file, or null when there is none. */
export async function baked(name) {
  try {
    const res = await fetch(new URL(`data/${name}.json`, HERE));
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** A fresh seed for a throw: 53 random bits, which a JSON number carries exactly. */
export function seed() {
  const [hi, lo] = crypto.getRandomValues(new Uint32Array(2));
  return (hi & 0x1fffff) * 0x100000000 + lo;
}
