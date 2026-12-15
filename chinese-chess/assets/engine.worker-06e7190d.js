"use strict";
(() => {
  // src/worker/runtime.ts
  var NET_PATH = "/pikafish.nnue";
  var CACHE_NAME = "pikafish-net-v1";
  function startEngineWorker(scope) {
    const state = { module: null, command: null, ready: false };
    const post = (message) => scope.postMessage(message);
    const fail = (code, error, fatal = false) => {
      post({
        type: "error",
        code,
        message: error instanceof Error ? error.message : String(error),
        fatal
      });
    };
    scope.addEventListener("message", async (event) => {
      const message = event.data;
      if (!message || typeof message !== "object") return;
      if (message.type === "init") {
        try {
          await initialize(message);
          post({ type: "ready", netBytes, netCached: cached });
        } catch (error) {
          fail(errorCode(error), error, true);
        }
        return;
      }
      if (message.type === "command") {
        if (!state.ready || !state.command) {
          post({ type: "error", code: "ENGINE_INIT_FAILED", message: "Engine is not ready." });
          return;
        }
        try {
          state.command(message.command);
        } catch (error) {
          post({
            type: "error",
            code: "ENGINE_CRASHED",
            message: error instanceof Error ? error.message : String(error)
          });
        }
        return;
      }
      if (message.type === "dispose") {
        state.ready = false;
        state.command = null;
        state.module = null;
        scope.close();
      }
    });
    let netBytes = 0;
    let cached = false;
    async function initialize(message) {
      const result = await loadNet(message.net, message.verifyNet);
      netBytes = result.bytes.byteLength;
      cached = result.cached;
      importScripts(message.jsUrl);
      const factory = scope.Pikafish;
      if (typeof factory !== "function") {
        throw Object.assign(new Error("Pikafish factory missing after importScripts()."), {
          code: "ASSET_LOAD_FAILED"
        });
      }
      const module = await factory({
        locateFile: (file) => file.endsWith(".wasm") ? message.wasmUrl : file,
        mainScriptUrlOrBlob: message.jsUrl,
        print: (line) => post({ type: "line", line: String(line) }),
        printErr: (line) => post({ type: "stderr", line: String(line) }),
        noInitialRun: true
      });
      module.FS.writeFile(NET_PATH, result.bytes);
      const initializeEngine = module.cwrap("pikafish_initialize", null, []);
      const command = module.cwrap("pikafish_command", null, ["string"]);
      state.module = module;
      state.command = command;
      initializeEngine();
      try {
        module.FS.unlink?.(NET_PATH);
      } catch {
      }
      state.ready = true;
      post({
        type: "net-progress",
        loaded: result.bytes.byteLength,
        total: result.bytes.byteLength,
        cached: result.cached
      });
    }
    async function loadNet(source, verify) {
      if (source.kind === "data") {
        const bytes2 = new Uint8Array(source.data);
        await verifyHash(bytes2, source.sha256, verify);
        return { bytes: bytes2, cached: false };
      }
      const cacheable = source.cache !== false && !!source.sha256 && typeof caches !== "undefined";
      const key = cacheable ? cacheKey(source.sha256) : null;
      if (key) {
        const cache = await caches.open(CACHE_NAME);
        const hit = await cache.match(key);
        if (hit) {
          const bytes2 = new Uint8Array(await hit.arrayBuffer());
          try {
            await verifyHash(bytes2, source.sha256, verify);
            post({
              type: "net-progress",
              loaded: bytes2.byteLength,
              total: bytes2.byteLength,
              cached: true
            });
            return { bytes: bytes2, cached: true };
          } catch (error) {
            await cache.delete(key).catch(() => void 0);
            if (error && typeof error === "object" && "code" in error && error.code === "NET_HASH_MISMATCH") {
              post({ type: "stderr", line: "Cached NNUE failed verification; downloading again." });
            } else {
              throw error;
            }
          }
        }
      }
      const response = await fetch(source.url);
      if (!response.ok) {
        throw Object.assign(new Error(`Network fetch failed: HTTP ${response.status}`), {
          code: "NET_LOAD_FAILED"
        });
      }
      const total = Number(response.headers.get("content-length") ?? 0) || 0;
      let bytes;
      if (!response.body) {
        bytes = new Uint8Array(await response.arrayBuffer());
        post({ type: "net-progress", loaded: bytes.byteLength, total: total || bytes.byteLength });
      } else {
        const reader = response.body.getReader();
        const chunks = [];
        let loaded = 0;
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          chunks.push(value);
          loaded += value.byteLength;
          post({ type: "net-progress", loaded, total });
        }
        bytes = new Uint8Array(loaded);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
      }
      await verifyHash(bytes, source.sha256, verify);
      if (key) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(
          key,
          new Response(toArrayBuffer(bytes), {
            headers: { "Content-Type": "application/octet-stream" }
          })
        ).catch(() => void 0);
      }
      return { bytes, cached: false };
    }
  }
  async function verifyHash(bytes, expected, verify) {
    if (!expected || !verify) return;
    if (!globalThis.crypto?.subtle) {
      throw Object.assign(new Error("SHA-256 verification is unavailable in this context."), {
        code: "NET_HASH_MISMATCH"
      });
    }
    const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(bytes));
    const actual = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
    if (actual !== expected.toLowerCase()) {
      throw Object.assign(new Error(`NNUE SHA-256 mismatch: expected ${expected}, got ${actual}`), {
        code: "NET_HASH_MISMATCH"
      });
    }
  }
  function cacheKey(sha256) {
    return new Request(`https://pikafish-js.local/net/${sha256.toLowerCase()}`);
  }
  function toArrayBuffer(bytes) {
    if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
      return bytes.buffer;
    }
    return bytes.slice().buffer;
  }
  function errorCode(error) {
    if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
      return error.code;
    }
    return "ENGINE_INIT_FAILED";
  }

  // src/worker/worker-entry.ts
  startEngineWorker(self);
})();
//# sourceMappingURL=engine.worker.js.map
