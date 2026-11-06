self.onmessage = async () => {
  const r = {};
  try { const b = await (await fetch('tiny.wasm')).arrayBuffer(); const m = await WebAssembly.instantiate(b); r.wasm = 'ok ' + m.instance.exports.add(2, 3); } catch (e) { r.wasm = 'FAIL ' + e; }
  try { importScripts('probe.js'); r.importScripts = self.__probeScript || 'no global'; } catch (e) { r.importScripts = 'FAIL ' + e; }
  postMessage(r);
};
