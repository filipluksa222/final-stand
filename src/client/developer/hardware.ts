import type { WebGLRenderer } from "three";

export function hardware(renderer: WebGLRenderer) {
  const gl = renderer.getContext();
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const ua = navigator.userAgent;
  const browser =
    ua.match(/(?:Edg|Firefox|OPR)\/[\d.]+/)?.[0] ??
    ua.match(/(?:Chrome|Version)\/[\d.]+/)?.[0] ??
    null;
  const os = ua.match(/Windows NT [\d.]+|Android [\d.]+|Mac OS X [\d_]+|Linux/)?.[0] ?? null;
  const { maxTextureSize, maxVertexTextures, maxAttributes } = renderer.capabilities;
  return {
    browser,
    os,
    logicalProcessors: navigator.hardwareConcurrency || null,
    deviceMemoryHintGiB: (Reflect.get(navigator, "deviceMemory") as number | undefined) ?? null,
    webgl: gl.getParameter(gl.VERSION) as string,
    renderer: debug ? (gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) as string) : null,
    maxTextureSize,
    maxVertexTextures,
    maxAttributes,
    antialias: gl.getContextAttributes()?.antialias ?? null,
    timerExtension: !!gl.getExtension("EXT_disjoint_timer_query_webgl2"),
    gpuUtilization: null,
    temperature: null,
    vram: null,
  };
}

// Poll only available results. A disjoint interval invalidates the entire queue.
export function gpuTimer(gl: WebGL2RenderingContext) {
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const pending: WebGLQuery[] = [];
  let active = false,
    ms: number | null = null;
  function reset() {
    for (const q of pending) gl.deleteQuery(q);
    pending.length = 0;
    ms = null;
  }
  return {
    reset,
    read: () => ms,
    begin() {
      if (!ext || gl.isContextLost()) return;
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        reset();
        return;
      }
      const q = pending[0];
      if (q && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
        pending.shift();
        gl.deleteQuery(q);
        ms = Number.isFinite(ns) && ns > 0 ? ns / 1e6 : null;
      }
      if (pending.length >= 4) return;
      const next = gl.createQuery();
      if (!next) return;
      pending.push(next);
      gl.beginQuery(ext.TIME_ELAPSED_EXT, next);
      active = true;
    },
    end() {
      if (active && ext) gl.endQuery(ext.TIME_ELAPSED_EXT);
      active = false;
    },
  };
}
