// Connector for AdbServerClient (@yume-chan/adb): each connect() is a WebSocket to the local bridge (tools/adb-bridge.mjs),
// which pipes the bytes to the computer's adb server. Used by src/adb.js (page) and test/bridge-test.mjs (node).
export const BRIDGE_URL = "ws://127.0.0.1:15037";

export function wsConnector(url = BRIDGE_URL, timeoutMs = 8000) {
  return {
    async connect() {
      const ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";
      await new Promise((ok, bad) => {
        const t = setTimeout(() => { try { ws.close(); } catch (e) {} bad(new Error("NO_BRIDGE")); }, timeoutMs);
        ws.onopen = () => { clearTimeout(t); ok(); };
        ws.onerror = () => { clearTimeout(t); bad(new Error("NO_BRIDGE")); };
      });
      let done, code = 0; const closed = new Promise((r) => { done = r; });
      const readable = new ReadableStream({
        start(c) {
          ws.onmessage = (e) => c.enqueue(new Uint8Array(e.data));
          ws.onclose = (e) => { code = e.code; try { c.close(); } catch (e) {} done(undefined); };
          ws.onerror = () => { try { c.error(new Error("BRIDGE_ERROR")); } catch (e2) {} done(undefined); };
        },
        cancel() { try { ws.close(); } catch (e) {} }
      });
      const writable = new WritableStream({
        write(chunk) {
          // chunk is a Uint8Array, or a Consumable { value, consume() }
          const v = chunk && chunk.value ? chunk.value : chunk;
          ws.send(v);
          if (chunk && chunk.consume) chunk.consume();
        },
        close() { try { ws.close(); } catch (e) {} },
        abort() { try { ws.close(); } catch (e) {} }
      });
      return { readable, writable, closed, code: () => code, close: () => { try { ws.close(); } catch (e) {} } };
    },
    addReverseTunnel() { throw new Error("NOT_SUPPORTED"); },
    removeReverseTunnel() {},
    clearReverseTunnels() {}
  };
}
