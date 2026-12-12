// Draw the original SVG's alpha mask over an independently animated silk surface.
const maxGusts = 8;
const gustLifetime = 1.55;

const vertexSource = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
  uv = vec2(corner.x, 1.0 - corner.y);
}`;

const fragmentSource = `#version 300 es
precision highp float;
uniform sampler2D wordmark;
uniform float time;
uniform float aspect;
uniform vec4 gusts[${maxGusts}];
in vec2 uv;
out vec4 color;

float silk(vec2 point) {
  float height = 0.0;
  for (int i = 0; i < ${maxGusts}; i++) {
    vec4 event = gusts[i];
    if (event.w == 0.0) continue;
    float age = max(event.z, 0.0);
    vec2 delta = (point - event.xy) * vec2(aspect, 1.0);
    float phase = (time - age) * 4.3 + dot(event.xy, vec2(11.3, 7.7));
    vec2 direction = vec2(cos(phase), sin(phase));
    float skew = dot(delta, direction);
    float distance = sqrt(dot(delta, delta) + 0.42 * skew * skew);
    float front = distance - age * 0.46;
    float fade = smoothstep(0.0, 0.13, age) * (1.0 - smoothstep(0.63, ${gustLifetime}, age));
    float envelope = exp(-front * front * 39.0 - age * 2.1);
    height += sin(front * 23.0 - 1.1 + sin(skew * 8.0 + phase) * 0.55)
      * envelope * fade * event.w;
  }
  return height;
}

void main() {
  float height = silk(uv);
  vec2 slope = vec2(silk(uv + vec2(0.006, 0.0)), silk(uv + vec2(0.0, 0.006))) - height;
  vec2 displacement = vec2(height * 0.005 + slope.x * 0.012, height * 0.009 + slope.y * 0.014);
  float mask = texture(wordmark, uv - displacement).a;
  vec2 light = normalize(vec2(-0.55, -0.75) + vec2(sin(time * 1.07), cos(time * 0.71)) * 0.23);
  float sheen = smoothstep(0.0, 0.07, dot(-slope, light));
  float shadow = smoothstep(0.0, 0.10, dot(slope, light));
  float inkPosition = clamp((uv.y - 0.077) / 0.852, 0.0, 1.0);
  vec3 ink = mix(vec3(249.0, 248.0, 255.0), vec3(166.0, 168.0, 223.0), inkPosition) / 255.0;
  vec3 highlight = vec3(0.80, 0.90, 1.0);
  color = vec4(mix(ink, highlight, sheen * 0.48) * (1.0 - shadow * 0.13), mask);
}`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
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

async function animateWordmark(title, image) {
  try {
    await image.decode();
  } catch {
    return;
  }

  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'hero-silk';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false });
  if (!gl) return;

  const mask = document.createElement('canvas');
  mask.width = image.naturalWidth * 3;
  mask.height = image.naturalHeight * 3;
  const raster = mask.getContext('2d');
  if (!raster) return;
  raster.drawImage(image, 0, 0, mask.width, mask.height);

  let uniforms;
  let visible = false;
  let frame = 0;
  let previousPointer;
  let lastBreeze = -Infinity;
  const gusts = [];
  const gustData = new Float32Array(maxGusts * 4);

  function initialize() {
    const program = createProgram(gl);
    if (!program) return;
    gl.useProgram(program);
    uniforms = Object.fromEntries(
      ['time', 'aspect', 'gusts'].map(name => [name, gl.getUniformLocation(program, name)])
    );

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
    gl.generateMipmap(gl.TEXTURE_2D);

    if (gl.getError() !== gl.NO_ERROR) uniforms = undefined;
  }

  function draw(now) {
    frame = 0;
    const time = now / 1000;
    while (gusts.length && time - gusts[0].time >= gustLifetime) gusts.shift();
    if (!gusts.length) {
      delete title.dataset.silk;
      return;
    }
    gl.uniform1f(uniforms.time, time);
    gl.uniform1f(uniforms.aspect, canvas.width / canvas.height);
    gustData.fill(0);
    gusts.forEach(({ x, y, time: start, strength }, index) => {
      gustData.set([x, y, time - start, strength], index * 4);
    });
    gl.uniform4fv(uniforms.gusts, gustData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    title.dataset.silk = 'active';
    frame = requestAnimationFrame(draw);
  }

  const canAnimate = () => uniforms && visible && !preference.matches && !document.hidden;

  function sync() {
    const enabled = canAnimate();
    if (enabled && !frame && gusts.length) frame = requestAnimationFrame(draw);
    if (!enabled) {
      cancelAnimationFrame(frame);
      frame = 0;
      gusts.length = 0;
      previousPointer = undefined;
      delete title.dataset.silk;
    }
  }

  function addGust(position, strength) {
    if (gusts.length === maxGusts) gusts.shift();
    gusts.push({ ...position, strength });
    sync();
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(title.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(title.clientHeight * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function pointerPosition(event) {
    const bounds = title.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) / bounds.width,
      y: (event.clientY - bounds.top) / bounds.height,
      time: performance.now() / 1000
    };
  }

  title.addEventListener('pointermove', event => {
    if (!canAnimate() || event.pointerType === 'touch') return;
    const position = pointerPosition(event);
    if (previousPointer && position.time - lastBreeze >= 0.19) {
      const elapsed = Math.max(0.016, position.time - previousPointer.time);
      const speed = Math.hypot(position.x - previousPointer.x, position.y - previousPointer.y) / elapsed;
      if (speed > 0.15) {
        lastBreeze = position.time;
        addGust(position, Math.min(0.46, 0.12 + speed * 0.22));
      }
    }
    previousPointer = position;
  }, { passive: true });

  title.addEventListener('pointerleave', () => { previousPointer = undefined; });
  title.addEventListener('pointerdown', event => {
    if (canAnimate() && event.isPrimary && event.button === 0) {
      addGust(pointerPosition(event), 0.68);
    }
  }, { passive: true });

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    uniforms = undefined;
    sync();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    initialize();
    resize();
    sync();
  });

  initialize();
  if (!uniforms) return;
  title.append(canvas);
  resize();
  new ResizeObserver(resize).observe(title);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(title);
  document.addEventListener('visibilitychange', sync);
  preference.addEventListener('change', sync);
}

const title = document.querySelector('#hero-title');
const image = title?.querySelector('img');
if (image) animateWordmark(title, image);
