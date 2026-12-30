// A banked gull. The wing joints fold on the upstroke, primaries trail the
// wrist, and the view changes from side-on to foreshortened as it turns away.
const sin = Math.sin,
  cos = Math.cos,
  tau = 2 * Math.PI
const clamp = (x) => Math.max(0, Math.min(x, 1))
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
function gull(ctx, x, y, size, t, turn, bank, climb, night, far = false) {
  const phase = t * tau * 1.14
  const beats = 0.045 + 0.94 * ease((sin(0.98 * t - 1.47) + 0.3) / 0.85)
  const stroke = 0.12 + beats * (0.5 * sin(phase) + 0.07)
  const wrist = beats * 0.38 * sin(phase - 0.72) - 0.055
  const fold = beats * 0.13 * (1 + cos(phase))
  const yaw = turn,
    f = cos(yaw),
    side = sin(yaw)
  const white = night ? '#dfebf8' : '#fffbed',
    tip = night ? '#293e59' : '#18374e'
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(climb)
  ctx.scale(size, Math.abs(size))
  const shape = (color, pts) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(...pts[0])
    for (let k = 1; k < pts.length; k++) {
      const p = pts[k]
      if (p.length === 2) ctx.lineTo(...p)
      else if (p.length === 4) ctx.quadraticCurveTo(...p)
      else ctx.bezierCurveTo(...p)
    }
    ctx.closePath()
    ctx.fill()
  }
  if (far || Math.abs(size) < 10) {
    const a = stroke + 0.05
    const tint = night ? '#eff1f6' : '#153447'
    for (let j of [-1, 1]) {
      const d = sin(bank) * j,
        el = 0.44 * (d - a) - 0.04,
        ext = cos(bank) * (1 - 0.23 * Math.abs(stroke))
      shape(tint, [
        [-0.08, 0.054],
        [j * 0.29, el - 0.09, j * 0.53 * ext, el - 0.047],
        [j * 0.83 * ext, el + 0.015, j * ext, d - a - wrist + 0.03],
        [j * 0.84 * ext, el + 0.095, j * 0.53 * ext, el + 0.047],
        [j * 0.26, el + 0.052, 0.045, 0.087],
      ])
    }
    ctx.fillStyle = tint
    ctx.beginPath()
    ctx.ellipse(-0.015, 0, 0.139, 0.08, 0, 0, tau)
    ctx.fill()
    ctx.restore()
    return
  }
  function wing(j) {
    const angle = bank * j - stroke
    const elbow = 0.3,
      arm = 0.52,
      ext = 0.51 - fold * 0.4
    const en = cos(angle) * arm,
      ey = sin(angle) * arm
    const project = (r, sweep) => {
      const dist = r <= arm ? r * cos(angle) : en + (r - arm) * cos(angle - wrist) * (ext / 0.51)
      const height = r <= arm ? r * sin(angle) : ey + (r - arm) * sin(angle - wrist)
      const back = sweep - (r > arm ? (r - arm) * (0.3 + fold) : 0)
      return [j * dist * side + f * back, height - 0.11 * (back * side - j * dist * f)]
    }
    const pale = j === 1 ? white : night ? '#a2bad1' : '#d2dbdc'
    const shade = j === 1 ? (night ? '#8daac5' : '#acbdc7') : night ? '#6e89a6' : '#899eac'
    const color = ctx.createLinearGradient(0, 0, ...project(1, 0))
    color.addColorStop(0, shade)
    color.addColorStop(0.47, pale)
    color.addColorStop(0.76, j === 1 ? '#eef0e9' : '#cbd4d9')
    color.addColorStop(1, tip)
    shape(color, [
      project(0.005, 0.051),
      [...project(0.19, 0.129), ...project(0.3, 0.059), ...project(0.49, 0.115)],
      [...project(0.7, 0.17), ...project(0.96, 0.057), ...project(1.03, -0.039)],
      [...project(0.82, -0.052), ...project(0.65, -0.119), ...project(0.47, -0.104)],
      [...project(0.23, -0.12), ...project(0.16, -0.078), ...project(0.018, -0.148)],
    ])
    shape(pale, [
      project(0, 0.052),
      [...project(0.25, 0.129), ...project(0.28, 0.036), ...project(0.52, 0.12)],
      [...project(0.61, 0.14), ...project(0.78, 0.11), ...project(0.86, 0.078)],
      [...project(0.62, 0.068), ...project(0.55, -0.055), ...project(0.39, 0.015)],
      project(0.04, -0.04),
    ])
    for (let i = 0; i < 7; i++) {
      const r = 0.64 + i * 0.061
      const shade2 = ctx.createLinearGradient(...project(0.52, 0.095), ...project(r + 0.04, -0.067))
      shade2.addColorStop(0, pale)
      shade2.addColorStop(0.47, pale)
      shade2.addColorStop(0.72, shade)
      shade2.addColorStop(1, tip)
      shape(shade2, [
        project(0.54, 0.01 + 0.014 * i),
        [...project(r - 0.1, -0.103 + 0.017 * i), ...project(r + 0.04, -0.142 + 0.017 * i)],
        [...project(r + 0.02, -0.057 + 0.02 * i), ...project(0.54, 0.028 + 0.014 * i)],
      ])
    }
    shape('#ffffff44', [
      project(0.02, 0.063),
      [...project(0.18, 0.14), ...project(0.26, 0.065), ...project(0.46, 0.107)],
      [...project(0.25, 0.033), ...project(0.14, 0.102), ...project(0.03, 0.046)],
    ])
  }
  wing(-1)
  const cx = f * 0.28,
    tail = -0.3 * f
  shape(white, [
    [-0.1, 0],
    [tail - 0.12, -0.07],
    [tail - 0.11, -0.022],
    [tail - 0.087, 0],
    [tail - 0.11, 0.023],
    [tail - 0.118, 0.057],
    [tail - 0.106, 0.102],
    [tail - 0.05, 0.132],
    [-0.08, 0.066],
  ])
  shape(night ? '#b0c5d7' : '#d2d8d6', [
    [tail - 0.098, 0.04],
    [-0.12, 0.008],
    [tail - 0.065, 0.108],
  ])
  const belly = ctx.createLinearGradient(0, -0.065, 0.02, 0.129)
  belly.addColorStop(0, white)
  belly.addColorStop(0.5, night ? '#becddc' : '#eaebe4')
  belly.addColorStop(1, night ? '#819cb6' : '#93a5ad')
  shape(belly, [
    [tail - 0.02, 0.02],
    [-0.1, -0.12, cx - 0.12, -0.054, cx, -0.083],
    [cx + 0.075, -0.099, cx + 0.12, -0.042, cx + 0.102, -0.023],
    [cx + 0.012, -0.06, cx - 0.035, 0.103, -0.039, 0.093],
    [-0.17, 0.104, tail - 0.015, 0.02],
  ])
  shape(night ? '#a4aab7' : '#b69463', [
    [cx + 0.078, -0.048],
    [cx + 0.124, -0.045, cx + 0.191, -0.013],
    [cx + 0.154, -0.005, cx + 0.074, -0.023],
  ])
  ctx.fillStyle = tip
  ctx.beginPath()
  ctx.arc(cx + 0.04, -0.05, 0.012, 0, tau)
  ctx.fill()
  wing(1)
  ctx.restore()
}
function noise(seed = 612) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}
function interpolate(keys, k) {
  let i = 1
  while (i < keys.length - 1 && k > keys[i][0]) i++
  const l = keys[i - 1],
    r = keys[i],
    p = keys[Math.max(0, i - 2)],
    n = keys[Math.min(keys.length - 1, i + 1)]
  const u = clamp((k - l[0]) / (r[0] - l[0]))
  return l.slice(1).map((v, j) => {
    j++
    return (
      0.5 *
      (2 * v +
        (r[j] - p[j]) * u +
        (2 * p[j] - 5 * v + 4 * r[j] - n[j]) * u * u +
        (-p[j] + 3 * v - 3 * r[j] + n[j]) * u * u * u)
    )
  })
}
export function createScene(el) {
  const ctx = el.getContext('2d')
  let w = 0,
    h = 0,
    ratio = 1,
    portrait,
    edge,
    stars = [],
    glints = [],
    paths,
    frame = 0,
    last = 0,
    time = 0,
    moving = false,
    night = false
  function resize() {
    w = el.clientWidth
    h = el.clientHeight
    ratio = Math.min(2, window.devicePixelRatio || 1)
    el.width = Math.round(w * ratio)
    el.height = Math.round(h * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    const rnd = noise()
    portrait = w <= h
    edge = portrait
      ? 0.35 + 0.02 * Math.max((2 * w) / h, 1)
      : Math.max(0.115, 0.44 - 0.119 * Math.max(1, (0.66667 * w) / h))
    paths = portrait
      ? [
          [0, -0.28, 0.27, 1.14],
          [0.14, 0.24, 0.235, 1],
          [0.29, 0.59, 0.169, 0.65],
          [0.47, 0.83, 0.224, 0.34],
          [0.69, 0.7, 0.3, 0.18],
          [1, 0.54, edge, 0.03],
        ]
      : [
          [0, -0.13, 0.57, 1.17],
          [0.14, 0.145, 0.435, 1],
          [0.27, 0.222, 0.322, 0.69],
          [0.4, 0.305, edge * 0.61, 0.44],
          [0.56, 0.454, edge * 0.43, 0.24],
          [0.75, 0.612, edge * 0.66, 0.13],
          [1, 0.7, edge + 0.005, 0.035],
        ]
    stars = Array.from({ length: Math.round((w * h * edge) / 1380) + 85 }, (_, i) => ({
      x: rnd() * w,
      y: rnd() * h * edge,
      r: 0.32 + Math.pow(rnd(), 3) * 1.13,
      phase: rnd() * tau,
      rate: 0.7 + rnd() * 1.85,
      tint: rnd() < 0.35 ? '#ffe9ae' : '#e1f4ff',
      flare: i % 17 === 0,
    }))
    glints = Array.from({ length: 50 }, (_, i) => ({
      x: (0.035 + rnd() * 0.35) * w,
      y: (portrait ? 0.65 : 0.605) * h + rnd() * h * (portrait ? 0.1 : 0.18),
      phase: rnd() * tau,
      len: (0.002 + rnd() * 0.014) * w,
    }))
    paint()
  }
  function sparkle(x, y, r, tint, halo) {
    ctx.fillStyle = tint
    if (halo) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 7)
      g.addColorStop(0, tint)
      g.addColorStop(0.14, tint + '65')
      g.addColorStop(0.37, tint + '1c')
      g.addColorStop(1, tint + '00')
      ctx.fillStyle = g
      ctx.fillRect(x - r * 7, y - r * 7, 14 * r, 14 * r)
      ctx.fillStyle = tint
      ctx.beginPath()
      ctx.moveTo(x - r * 2.5, y)
      ctx.quadraticCurveTo(x, y, x, y - r * 3.7)
      ctx.quadraticCurveTo(x, y, x + r * 2.5, y)
      ctx.quadraticCurveTo(x, y, x, y + r * 3.7)
      ctx.quadraticCurveTo(x, y, x - r * 2.5, y)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fill()
  }
  function starlight(t) {
    for (const s of stars) {
      const pulse = 0.5 + 0.5 * sin(t * s.rate + s.phase)
      const glimmer = 0.4 + 0.6 * pulse
      const x = (s.x + t * 0.65) % w
      const dim = 1 - ease((s.y / (edge * h) - 0.68) / 0.31)
      ctx.globalAlpha = (s.flare ? 0.72 + 0.28 * pulse : glimmer) * dim
      sparkle(x, s.y, s.r * (0.77 + 0.35 * pulse) + (s.flare ? 0.94 * pulse : 0), s.tint, s.flare)
    }
    const stage = (t + 1.28) % 9.8
    if (stage < 1.6) {
      const prog = stage / 1.6
      const x = w * (0.61 - 0.23 * prog),
        y = h * edge * (0.06 + 0.67 * prog)
      ctx.globalAlpha = Math.pow(sin(prog * Math.PI), 2)
      const dx = w * 0.092,
        dy = -h * edge * 0.268
      const grad = ctx.createLinearGradient(x, y, x + dx, y + dy)
      grad.addColorStop(0, '#fffce4')
      grad.addColorStop(1, '#badfff00')
      ctx.strokeStyle = grad
      ctx.lineWidth = 1.35
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + dx, y + dy)
      ctx.stroke()
      sparkle(x, y, 1.22, '#fffce5', true)
    }
    ctx.globalAlpha = 1
  }
  function paint() {
    if (!w || !h) return
    ctx.clearRect(0, 0, w, h)
    if (night) starlight(time)
    for (const g of glints) {
      const q = (time * 0.32 + g.phase) % 1,
        b = Math.pow(sin(q * Math.PI), 7)
      ctx.globalAlpha = b * 0.74
      ctx.fillStyle = night ? '#c6efff' : '#fff8ce'
      const x = g.x + g.len * q
      ctx.beginPath()
      ctx.ellipse(x, g.y, g.len * b, 0.9, 0, 0, tau)
      ctx.fill()
      if (b > 0.88 && g.len > w * 0.011)
        sparkle(x, g.y, b * 0.78, night ? '#e8f8ff' : '#fffbdb', true)
    }
    // Far birds follow one another across the sky, banking into the valley.
    const period = 16
    const flock = ((time + 5.3) % period) / period
    const span = Math.min(1, w / 960)
    for (let i = 0; i < 7; i++) {
      const wing = i % 2 === 0 ? -1 : 1,
        rank = Math.ceil(i / 2)
      const s = clamp((flock - rank * 0.033) / (1 - rank * 0.033))
      const x = 1.08 - 0.81 * s + rank * 0.021 * (1 - s)
      const y =
        edge *
        (0.31 +
          0.66 * s * s +
          0.082 * sin(s * 6.48) +
          wing * rank * 0.057 * (1 - s) +
          0.024 * sin(1.16 * time + i))
      ctx.globalAlpha = clamp((1 - s) * 3.65) * (0.81 - 0.065 * rank)
      const size = (6.5 + span * 14) * (1 - 0.73 * s) * (1 - 0.07 * rank)
      gull(
        ctx,
        x * w,
        y * h,
        -size,
        time * 0.91 + i * 0.67,
        1.2,
        0.21 * sin(time * 0.69 + i * 0.88),
        -0.18,
        night,
        true,
      )
    }
    // A near bird glides into the painting, climbs above the title, and recedes.
    const p = ((time + 2.31) % 16.5) / 16.5
    const [x, y, scale] = interpolate(paths, p)
    const lift = sin(time * 1.67 + 0.7) * 0.011 * scale
    const heading = 0.61 + 0.87 * ease((p - 0.14) * 2.9)
    const bank =
      (0.65 + 0.11 * cos(time * 1.62)) * (1 - ease((p - 0.16) * 3.8)) + 0.17 * sin(time * 1.18)
    const size = portrait ? Math.min(w * 0.15, h * 0.065) : Math.min(w * 0.078, h * 0.129)
    ctx.globalAlpha = (night ? 0.86 : 1) * (1 - ease((p - 0.73) / 0.27))
    gull(
      ctx,
      w * x,
      h * (y + lift),
      size * scale,
      time,
      heading,
      bank,
      -0.25 + 0.32 * ease((p - 0.24) * 3) + 0.08 * sin(time * 1.98),
      night,
    )
    ctx.globalAlpha = 1
  }
  function animate(now) {
    if (!moving) return
    if (!last || now - last >= 1000 / 60 - 1) {
      time += last ? Math.min((now - last) / 1000, 0.14) : 0
      last = now
      paint()
    }
    frame = requestAnimationFrame(animate)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(el)
  resize()
  return {
    update(dark, play) {
      night = dark
      if (moving !== play) {
        cancelAnimationFrame(frame)
        last = 0
        moving = play
        if (play) frame = requestAnimationFrame(animate)
      }
      paint()
    },
    destroy() {
      moving = false
      cancelAnimationFrame(frame)
      observer.disconnect()
    },
  }
}
