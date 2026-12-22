'use client';

// React Bits Line Waves, adapted for the Becquerel hero.
// https://reactbits.dev/backgrounds/line-waves
// Copyright (c) 2026 David Haz. See public/react-bits-license.txt.
import { useEffect, useRef } from "react";
import d from "./review.module.css";

interface Program {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uPixel;
uniform float uTime;

// Fixed dark palette. Only the clock, line density and viewport vary at runtime.
uniform float uLines;
const float uWidth = 1.05;
const float uGlow = 0.34;
const float uBrightness = 1.12;
const float uHighlight = 0.95;
const float uHighlightWidth = 1.08;
const float uWarp = 0.86;
const float uScale = 1.25;
const vec3 uColor1 = vec3(0.19, 0.48, 1.0);
const vec3 uColor2 = vec3(0.49, 0.81, 1.0);
const vec3 uColor3 = vec3(0.23, 0.44, 1.0);
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}

float bend(vec2 p, float t) {
  vec2 q = p * 2.0 / uScale;
  float w = 0.6 * sin(q.x * 0.55 + t * 0.4 + 0.6 * sin(q.y * 0.9 - t * 0.28));
  w += 0.21 * sin(q.x * 1.3 - t * 0.33 + q.y * 0.8 + 1.3);
  w += 0.12 * sin(q.y * 2.3 + q.x * 0.9 - t * 0.37 + 0.4);
  return w * uWarp * uScale * 0.46;
}

float river(vec2 p, float y, float t) {
  float drift = 0.7 * (0.18 * sin(p.x * 1.6 - t * 0.33 + 0.7) + 0.1 * sin(p.x * 3.1 + t * 0.21));
  float center = 0.5 * (0.2 * sin(t * 0.17) + 0.08 * sin(t * 0.29 + 1.3));
  float width = 0.13 * uHighlightWidth;
  float near = (y - center - drift) / width;
  float far = (y + 0.22 * sin(t * 0.13 + 2.0) - drift * 0.6 + 0.3) / (width * 0.55);
  return max(exp(-near * near), exp(-far * far) * 0.7);
}

vec3 palette(float x) {
  x = fract(x) * 3.0;
  if (x < 1.0) return mix(uColor1, uColor2, smoothstep(0.0, 1.0, x));
  if (x < 2.0) return mix(uColor2, uColor3, smoothstep(1.0, 2.0, x));
  return mix(uColor3, uColor1, smoothstep(2.0, 3.0, x));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
  float t = uTime;
  float side = abs(uv.x * 2.0 - 1.0);
  p.y += 0.12 - 0.29 * side * side;

  float w = bend(p, t);
  float y = p.y + w;
  float phi = y * uLines;
  float fw = max(fwidth(phi), 1e-5);
  float crowd = smoothstep(0.18, 0.5, fw);

  float fold = smoothstep(1.3, 2.2, fw * uResolution.y / uLines);
  float shimmer = mix(1.0, smoothstep(0.15, 0.85, noise(vec2(y * 1.6 + t * 0.07, p.x * 0.55 - t * 0.22))), 0.5);
  float lit = max(river(p, y, t), fold * 0.9) * shimmer;
  float light = mix(1.0, 0.07 + 0.93 * lit, uHighlight);

  float dist = abs(fract(phi + 0.5) - 0.5) / fw;
  float width = uWidth * uPixel * (1.0 + 1.5 * lit * uHighlight);
  float cover = clamp(min(dist + width * 0.5, 0.5) - max(dist - width * 0.5, -0.5), 0.0, 1.0);
  cover = mix(cover, min(width * fw, 1.0), crowd);
  float halo = exp(-dist / (2.2 * uPixel)) * (1.0 - crowd) * uGlow;
  float thread = mix(1.0, 0.55 + 0.45 * hash(vec2(floor(phi + 0.5), 7.3)), 0.45 * (1.0 - crowd));

  // Fade into the page at the top and bottom and preserve the contrast of the hero copy.
  float edge = smoothstep(0.0, 0.32, uv.y) * (1.0 - smoothstep(0.56, 0.97, uv.y));
  float mask = mix(0.10, 1.0, smoothstep(0.22, 0.84, side));
  vec3 tint = palette(y * 0.3 + p.x * 0.2 + t * 0.012);
  float strength = (cover + halo) * thread * light * uBrightness * edge * mask;
  vec3 color = clamp(tint * strength, 0.0, 1.0);
  fragColor = vec4(color, max(color.r, max(color.g, color.b)));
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

const link = (gl: WebGL2RenderingContext): Program | null => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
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

// Keep the SVG in the server render until the first successful WebGL frame.
export function LineWaves() {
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
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1_250_000 / (width * height)));
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(shader.program);
        gl.uniform2f(shader.uniforms.uResolution, canvas.width, canvas.height);
        gl.uniform1f(shader.uniforms.uPixel, ratio);
        gl.uniform1f(shader.uniforms.uLines, Math.round(height / 7.5));
        resize = false;
      }
      if (last) phase += Math.min(now - last, 70) * 0.00024;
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
      shader ??= link(gl);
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
  }, []);

  return (
    <div className={d.light} aria-hidden="true">
      <canvas ref={ref}/>
      <svg className={d.still} viewBox="0 0 1600 400" preserveAspectRatio="none" aria-hidden="true" fill="none">
        {Array.from({length:32}, (_,i) =>
          <path key={i} stroke="currentColor" opacity={0.07 + 0.28 * (1-i/32)}
            d={["M -25",65+i*9,"C 180",170+i*4,"310",270-i*3,"800 307 S 1390",312-i*8, "1625",70+i*6].join(" ")} />
        )}
      </svg>
    </div>
  );
}
