import { loadImage } from './label.ts'

const WIDTH = 374
const HEIGHT = 1500
const FULL = Math.PI * 2
const DROPS = 1536

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 at;
void main() {
  at = vec2(corner.x + 1., 1. - corner.y) * vec2(${WIDTH / 2}., ${HEIGHT / 2}.);
  gl_Position = vec4(corner, 0., 1.);
}`

// `at` is in the photo's units. The photo supplies the light, which stays where it is as the bottle turns;
// the drops and the cap's ridges are fixed to the surface, so they travel through that light.
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
out vec4 colour;
uniform sampler2D photo, drops, edges;
uniform float turn;
uniform vec3 cap;

vec2 edgesAt(float y) {
  vec4 e = texelFetch(edges, ivec2(0, int(clamp(y, 0., ${HEIGHT - 1}.))), 0) * 255.;
  return vec2(e.r * 256. + e.g, e.b * 256. + e.a) / 128.;
}
vec4 photoAt(vec2 p) { return texture(photo, p / vec2(${WIDTH}., ${HEIGHT}.)); }

/** The two tall studio lights, by the direction a surface faces. */
float lights(float facing) {
  float a = abs(facing);
  return smoothstep(.36, .5, a) * (1. - smoothstep(.85, 1.05, a));
}

void main() {
  colour = photoAt(at);
  vec2 e = edgesAt(at.y);
  float across = clamp((at.x - (e.x + e.y) / 2.) / ((e.y - e.x) / 2.), -1., 1.);
  float facing = asin(across);
  float around = facing - turn;

  // Cap: 21 ridges, as on a real one
  float ridge = cos(21. * around);
  float rim = 53. - 8. * sqrt(1. - across * across) + ridge;
  if (at.y < rim + 1.) {
    float depth = smoothstep(9., 34., at.y);
    float shine = lights(facing + depth * .75 * sin(21. * around));
    float grey = .035 + shine * .55 * mix(1., .35 + .65 * smoothstep(-.9, .5, ridge), depth);
    grey += .05 * depth * smoothstep(.5, 1., ridge);
    grey *= 1. - .6 * smoothstep(rim - 5., rim, at.y);
    colour.rgb = mix(colour.rgb, vec3(grey) * colour.a, smoothstep(9., 17., at.y) * (1. - smoothstep(rim, rim + 1., at.y)));
    // The paint, under the light. A black cap adds nothing
    float paint = (.5 + .5 * sqrt(1. - across * across)) * mix(1., .8 + .2 * ridge, depth) * (1. - .45 * smoothstep(rim - 6., rim, at.y));
    colour.rgb += (colour.a - colour.rgb) * cap * paint * (1. - smoothstep(rim, rim + 1., at.y));
  }

  // Drops: each is a small lens, showing the glass around it upside down
  vec4 drop = texture(drops, vec2(around / ${FULL}, at.y / ${HEIGHT}.));
  float cover = drop.a * (1. - smoothstep(.96, 1., abs(across))) * colour.a;
  if (cover > .004) {
    vec2 n = clamp((drop.rg * 255. - 128.) / 127. / max(drop.a, .5), -1., 1.);
    vec2 seen = at - n * vec2(46., 24.);
    vec2 s = edgesAt(seen.y);
    seen.x = clamp(seen.x, s.x + 8., s.y - 8.);
    vec4 glass = photoAt(seen);
    vec3 lens = glass.rgb / max(glass.a, .01);
    lens *= .62 + .75 * smoothstep(-.7, .9, n.y);
    lens *= 1. - .6 * smoothstep(.6, 1., length(n));
    lens += .7 * (1. - smoothstep(.12, .36, length(n - vec2(.34, -.42))));
    lens += .22 * smoothstep(.45, .7, n.y) * (1. - smoothstep(.75, .95, length(n)));
    colour.rgb = mix(colour.rgb, lens * colour.a, cover);
  }
}`

/** Where the glass starts and ends on each row, read from the photo's own outline. */
function findEdges(photo: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(photo, 0, 0)
  const { data } = ctx.getImageData(0, 0, WIDTH, HEIGHT)
  const alpha = (x: number, y: number) => data[(y * WIDTH + x) * 4 + 3] / 255
  const edges: [number, number][] = []
  for (let y = 0; y < HEIGHT; y++) {
    let left = 0
    let right = WIDTH - 1
    while (left < WIDTH / 2 && alpha(left, y) < 0.02) left++
    while (right > WIDTH / 2 && alpha(right, y) < 0.02) right--
    edges.push([left + 1 - alpha(left, y), right + alpha(right, y)])
  }
  return edges
}

/** Scatters drops over the unrolled glass, storing the way each point of a drop faces. The same every time. */
function scatterDrops(edges: [number, number][]) {
  const map = new Uint8Array(DROPS * DROPS * 4)
  for (let i = 0; i < map.length; i += 4) map[i] = map[i + 1] = 128
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const placed: { angle: number; y: number; r: number }[] = []

  for (let tries = 0; tries < 2600; tries++) {
    const r = tries < 90 ? 6 + random() * 4.5 : tries < 420 ? 3 + random() * 2.5 : 1.2 + random() * 1.6
    const y = random() < 0.8 ? 66 + random() * 746 : 1230 + random() * 216
    const angle = random() * FULL
    const radius = (edges[Math.round(y)][1] - edges[Math.round(y)][0]) / 2
    // The narrow neck has less glass to hold drops
    if (random() > radius / 184 || y + r > 818 && y < 1000 || y - r < 1226 && y > 1000) continue
    const apart = (d: { angle: number }) => Math.abs(((d.angle - angle + Math.PI * 3) % FULL) - Math.PI) * radius
    if (placed.some((d) => Math.hypot(apart(d), d.y - y) < (d.r + r) * 1.25)) continue
    placed.push({ angle, y, r })

    const [wide, tall] = [((r / radius) * DROPS) / FULL, (r * 1.08 * DROPS) / HEIGHT]
    const [cx, cy] = [(angle / FULL) * DROPS, (y / HEIGHT) * DROPS]
    for (let py = Math.floor(cy - tall - 1); py <= cy + tall + 1; py++) {
      for (let px = Math.floor(cx - wide - 1); px <= cx + wide + 1; px++) {
        const [nx, ny] = [(px + 0.5 - cx) / wide, (py + 0.5 - cy) / tall]
        const distance = Math.hypot(nx, ny)
        const cover = Math.max(0, Math.min(1, (1 - distance) * Math.min(wide, tall) + 0.5))
        if (!cover) continue
        const i = (py * DROPS + ((px + DROPS) % DROPS)) * 4
        const inside = Math.max(1, distance)
        map.set([128 + (nx / inside) * 127 * cover, 128 + (ny / inside) * 127 * cover, 0, cover * 255], i)
      }
    }
  }
  return map
}

/** Prepares a function that draws the glass, its drops and the cap as seen with the bottle turned by an angle. `large` leaves room to zoom in. */
export async function turnGlass(canvas: HTMLCanvasElement, large = false) {
  const photo = await loadImage('/bottle-clean.webp')
  canvas.width = large ? WIDTH * 2 : Math.min(WIDTH * 2, Math.round(canvas.clientWidth * devicePixelRatio))
  canvas.height = Math.round((canvas.width * HEIGHT) / WIDTH)
  const gl = canvas.getContext('webgl2')
  // Without it the clean photo underneath remains, and only the label turns
  if (!gl) return () => {}

  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program))
    return () => {}
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  const texture = (unit: number, name: string, filter: number, wrap: number, fill: () => void) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    fill()
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(gl.getUniformLocation(program, name), unit)
  }
  const pixels = (width: number, height: number, data: Uint8Array) =>
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
  const edges = findEdges(photo)
  const packed = new Uint8Array(edges.flatMap((row) => row.flatMap((x) => [Math.floor((x * 128) / 256), Math.floor(x * 128) % 256])))
  texture(0, 'drops', gl.LINEAR, gl.REPEAT, () => pixels(DROPS, DROPS, scatterDrops(edges)))
  texture(1, 'edges', gl.NEAREST, gl.CLAMP_TO_EDGE, () => pixels(1, HEIGHT, packed))
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  texture(2, 'photo', gl.LINEAR, gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo))

  const turned = gl.getUniformLocation(program, 'turn')
  const painted = gl.getUniformLocation(program, 'cap')
  gl.viewport(0, 0, canvas.width, canvas.height)
  /** `cap` is a colour such as #b3322c. */
  return (turn: number, cap: string) => {
    gl.uniform1f(turned, turn % FULL)
    gl.uniform3fv(painted, [1, 3, 5].map((i) => parseInt(cap.slice(i, i + 2), 16) / 255))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
