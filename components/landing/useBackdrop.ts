'use client';

// Shared WebGL lifecycle for React Bits Line Waves and Aurora.
// Copyright (c) 2026 David Haz. See public/react-bits-license.txt.
import { useEffect, useRef } from "react";

interface Program {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

const link = (gl: WebGL2RenderingContext, source: string): Program | null => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, source);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const uniforms: Program['uniforms'] = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let index = 0; index < count; index++) {
    const info = gl.getActiveUniform(program, index);
    if (info) uniforms[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
};

const frameInterval = 1000 / 30;

// Compile only when visible. Keep the static background for reduced motion
// and on devices where a low-power WebGL context isn't available.
export function useBackdrop(fragment: string, speed: number, maxPixels: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let contextLost = false;
    let raf = 0;
    let last = 0;
    let phase = 3.9;
    let gl: WebGL2RenderingContext | null = null;
    let shader: Program | null = null;
    let resize = true;

    function draw(now: number) {
      if (!canvas || !gl || !shader) return;
      raf = requestAnimationFrame(draw);
      if (!resize && now - last < frameInterval - 1) return;
      if (resize) {
        const width = Math.max(1, canvas.clientWidth);
        const height = Math.max(1, canvas.clientHeight);
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(maxPixels / (width * height)));
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(shader.program);
        gl.uniform2f(shader.uniforms.uResolution, canvas.width, canvas.height);
        if (shader.uniforms.uPixel) gl.uniform1f(shader.uniforms.uPixel, ratio);
        if (shader.uniforms.uLines) gl.uniform1f(shader.uniforms.uLines, Math.round(height / 7.5));
        resize = false;
      }
      if (last) phase += Math.min(now - last, 70) * speed / 1000;
      last = now;
      gl.uniform1f(shader.uniforms.uTime, phase);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!canvas.hasAttribute("data-ready")) canvas.setAttribute("data-ready", "");
    }

    function sync() {
      if (!canvas) return;
      if (!visible || document.hidden || motion.matches || contextLost) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        if (motion.matches || contextLost) canvas.removeAttribute("data-ready");
        return;
      }
      if (raf) return;
      gl ??= canvas.getContext("webgl2", {
        alpha: true, premultipliedAlpha: true, antialias: false,
        depth: false, stencil: false, powerPreference: "low-power"
      });
      if (!gl) return;
      shader ??= link(gl, fragment);
      if (!shader) return;
      resize = true;
      raf = requestAnimationFrame(draw);
    }

    function onLost(event: Event) {
      event.preventDefault();
      contextLost = true;
      shader = null;
      sync();
    }
    function onRestored() {
      contextLost = false;
      sync();
    }
    const size = new ResizeObserver(() => { resize = true; });
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    size.observe(canvas);
    viewport.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      cancelAnimationFrame(raf);
      viewport.disconnect();
      size.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (shader) gl?.deleteProgram(shader.program);
      canvas.removeAttribute("data-ready");
    };
  }, [fragment, speed, maxPixels]);
  return ref;
}
