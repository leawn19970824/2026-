// React Bits LightRays shader and pointer steering, adapted to static HTML.
const vertexSource = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform vec2 uSize;
uniform vec2 uAim;
uniform vec2 uOrigin;
uniform vec2 uPointer;
uniform float uShadow;
uniform float uTime;
uniform float uReveal;
uniform vec4 uPulses;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}

float shape(float strength, float width, float sharpness) {
  float edge = max(mix(0.5, 0.08, sharpness), width);
  return mix(strength, smoothstep(0.62 - edge, 0.62 + edge, strength), sharpness);
}

void main() {
  vec2 coord = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uResolution * uSize;
  vec2 origin = uSize * uOrigin;
  vec2 delta = coord - origin;
  float distance = length(delta);
  vec2 direction = delta / max(distance, 1e-4);
  float angle = dot(direction, uAim);
  float slope = fwidth(angle);
  float reach = 1.35 * max(uSize.x, uSize.y);
  float depth = distance / reach;
  float source = exp(-depth * depth * 9.0) * 0.9 + exp(-depth * 3.2) * 0.25;
  float glow = 0.6 * source * smoothstep(-0.2, 0.45, angle);
  float spread = pow(max(angle, 0.0), 1.25);
  float envelope = spread * clamp(1.0 - depth / 3.0, 0.0, 1.0) * clamp(1.0 - depth, 0.5, 1.0);

  float phaseA = angle * 36.2214 + uTime * 1.5;
  float phaseB = -angle * 21.11349 + uTime * 1.5;
  float phaseC = angle * 22.3991 + uTime * 1.1;
  float phaseD = -angle * 18.0234 + uTime * 1.1;
  float strengthA = clamp(0.75 + 0.15 * sin(phaseA) + 0.2 * cos(phaseB), 0.0, 1.0);
  float strengthB = clamp(0.75 + 0.15 * sin(phaseC) + 0.2 * cos(phaseD), 0.0, 1.0);
  float widthA = abs(0.15 * 36.2214 * cos(phaseA) + 0.2 * 21.11349 * sin(phaseB)) * slope;
  float widthB = abs(0.15 * 22.3991 * cos(phaseC) + 0.2 * 18.0234 * sin(phaseD)) * slope;
  float sharpness = mix(0.38, 0.08, smoothstep(0.12, 0.62, depth));
  float rayLight = envelope * (0.5 * shape(strengthA, widthA, sharpness) + 0.4 * shape(strengthB, widthB, sharpness));
  float around = atan(uAim.x * direction.y - uAim.y * direction.x, angle);
  vec2 drift = vec2(around * 2.2 + uTime * 0.035, depth * 2.6 - uTime * 0.11);
  float fog = 0.65 * valueNoise(drift * vec2(3.0, 1.0)) + 0.35 * valueNoise(drift * vec2(7.0, 2.3) + 4.1);
  rayLight *= mix(1.0, 0.25 + 1.2 * fog, 0.25);

  if (uShadow > 0.0) {
    vec2 toCursor = uPointer - origin;
    float cursorDistance = length(toCursor);
    float along = dot(delta, toCursor) / max(cursorDistance * cursorDistance, 1e-4);
    float side = abs(delta.x * toCursor.y - delta.y * toCursor.x) / max(cursorDistance, 1e-4);
    float trail = max(along - 1.0, 0.0);
    float width = 16.0 * max(along, 0.0) + 0.22 * trail * cursorDistance;
    float behind = smoothstep(0.97, 1.25, along) * exp(-trail * 1.1);
    rayLight *= 1.0 - uShadow * 0.62 * (1.0 - smoothstep(width * 0.3, max(width * 1.6, 1e-4), side)) * behind;
  }

  float boost = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = uPulses[i];
    if (age < 0.0 || age >= 2.0) continue;
    float wave = (depth - (0.05 + age * 1.05)) / (0.14 + age * 0.14);
    boost += exp(-wave * wave) * 0.9 * smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.0, 2.0, age));
  }

  float opening = uReveal * 2.6;
  float reveal = smoothstep(0.0, 0.5, uReveal) * (1.0 - smoothstep(opening - 0.35, opening, depth));
  float light = (rayLight * (1.0 + boost) + glow) * reveal;
  float level = light < 0.75 ? light : 0.75 + 0.25 * (1.0 - exp(-(light - 0.75) / 0.25));
  float near = clamp(1.2 - distance / uSize.y, 0.0, 1.0);
  vec3 hue = (vec3(0.1, 0.3, 0.5) + near * vec3(0.8, 0.6, 0.5)) * (vec3(59.0, 130.0, 246.0) / 255.0);
  hue = mix(hue, vec3(max(hue.r, max(hue.g, hue.b))), smoothstep(0.8, 1.0, level) * 0.45);
  fragColor = vec4(clamp(hue * level, 0.0, 1.0) * level, level) * 0.88;
}`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      gl.deleteProgram(program);
      return null;
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

function mountLightRays(canvas) {
  const section = document.body;
  const about = document.querySelector("#about");
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const origin = { x: 0.5, y: -0.12 };
  const pointer = { x: 0.5, y: 0.5, inside: false };
  const aim = { x: 0.5, y: 0.5 };
  const pulseTimes = [];
  const pulses = new Float32Array(4);
  let uniforms;
  let frame = 0;
  let last = 0;
  let time = 0;
  let width = 1;
  let height = 1;
  let shadow = 0;

  function initialize() {
    const program = createProgram(gl);
    if (!program) return;
    gl.useProgram(program);
    uniforms = Object.fromEntries(
      ['uResolution', 'uSize', 'uTime', 'uAim', 'uOrigin', 'uReveal', 'uPointer', 'uShadow', 'uPulses']
        .map(name => [name, gl.getUniformLocation(program, name)])
    );
    gl.uniform2f(uniforms.uOrigin, origin.x, origin.y);
  }

  function draw(now) {
    frame = 0;
    if (!uniforms || document.hidden) return;
    const fadeDistance = document.documentElement.clientHeight * .3;
    const progress = Math.min(1, Math.max(0, 1 - about.getBoundingClientRect().top / fadeDistance));
    canvas.style.opacity = progress * progress * (3 - 2 * progress);
    if (progress === 0) {
      last = 0;
      return;
    }
    const reduced = motion.matches;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    last = now;
    if (!reduced) time += dt;
    const active = pointer.inside && !reduced;
    const follow = 1 - Math.exp(-dt / 0.2);
    aim.x += ((active ? pointer.x : 0.5) - aim.x) * follow;
    aim.y += ((active ? pointer.y : 0.5) - aim.y) * follow;
    shadow += ((active ? 1 : 0) - shadow) * (1 - Math.exp(-dt / 0.25));
    const dx = (aim.x - origin.x) * width;
    const dy = (aim.y - origin.y) * height;
    const length = Math.hypot(dx, dy) || 1;
    const x = reduced ? 0 : dx / length * 0.1;
    const y = 0.85 + (reduced ? 0 : dy / length * 0.1);
    const norm = Math.hypot(x, y);
    while (pulseTimes.length && time - pulseTimes[0] >= 2) pulseTimes.shift();
    pulses.fill(-1);
    if (!reduced) pulseTimes.forEach((at, i) => { pulses[i] = time - at; });
    gl.uniform1f(uniforms.uTime, reduced ? 0 : time);
    gl.uniform2f(uniforms.uAim, x / norm, y / norm);
    gl.uniform2f(uniforms.uPointer, pointer.x * width, pointer.y * height);
    gl.uniform1f(uniforms.uShadow, reduced ? 0 : shadow);
    gl.uniform4fv(uniforms.uPulses, pulses);
    gl.uniform1f(uniforms.uReveal, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!reduced) wake();
  }

  function wake() {
    if (!frame && uniforms && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function resize() {
    if (!uniforms) return;
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    const ratio = Math.min(devicePixelRatio || 1, 0.55, Math.sqrt(2.4e6 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
    gl.uniform2f(uniforms.uSize, width, height);
    wake();
  }

  initialize();
  if (!uniforms) return;
  new ResizeObserver(resize).observe(canvas);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('pageshow', wake);
  section.addEventListener('pointermove', event => {
    const bounds = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - bounds.left) / bounds.width;
    pointer.y = (event.clientY - bounds.top) / bounds.height;
    pointer.inside = true;
  }, { passive: true });
  section.addEventListener('pointerleave', () => { pointer.inside = false; });
  section.addEventListener('pointerdown', event => {
    if (motion.matches || !event.isPrimary || event.button !== 0) return;
    if (pulseTimes.length === pulses.length) pulseTimes.shift();
    pulseTimes.push(time);
  }, { passive: true });
  motion.addEventListener('change', () => { pulseTimes.length = 0; last = 0; wake(); });
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    uniforms = undefined;
  });
  canvas.addEventListener('webglcontextrestored', () => { initialize(); resize(); });
  resize();
}

document.querySelectorAll('.light-rays__canvas').forEach(mountLightRays);
