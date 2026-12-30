import wideLake from './art/lake-wide.webp'
import tallLake from './art/lake-tall.webp'

/*
 * The original scene supplies position, view angle and bank. Paint the two
 * articulated wings, tail and body into a small local canvas, then print the
 * whole bird in one pass so translucency doesn't build up where feathers meet.
 */
export function makePaintedGull(canvas, repaint) {
  const edge = 512
  const plate = document.createElement('canvas')
  plate.width = plate.height = edge
  const ctx = plate.getContext('2d')
  const { sin, cos, PI } = Math
  const smooth = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x))
  const units = edge / 2.65
  const tooth = document.createElement('canvas')
  tooth.width = tooth.height = edge
  const grain = tooth.getContext('2d', { willReadFrequently: true })

  // Take the actual direction and size of individual paint marks from an
  // uninterrupted patch of sky on the home page. Keep only the local relief,
  // not the blue of the sky. No frame-by-frame noise or full-screen filters.
  const sample = new Image()
  sample.onload = () => {
    if (!canvas.isConnected) return
    const wide = sample.width > sample.height
    grain.drawImage(sample, wide ? 620 : 294, wide ? 56 : 72, 212, 212, 0, 0, edge, edge)
    const pixels = grain.getImageData(0, 0, edge, edge)
    const data = pixels.data
    const relief = new Float32Array(data.length / 4)
    for (let i = 0; i < relief.length; i++)
      relief[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) * 0.25
    for (let y = 0; y < edge; y++)
      for (let x = 0; x < edge; x++) {
        const i = y * edge + x
        let tone = 0
        for (let dy = -12; dy <= 12; dy += 6)
          for (let dx = -12; dx <= 12; dx += 6)
            tone += relief[((y + dy + edge) % edge) * edge + ((x + dx + edge) % edge)]
        const d = relief[i] - tone / 25
        data[4 * i] = d > 0 ? 255 : 42
        data[4 * i + 1] = d > 0 ? 252 : 64
        data[4 * i + 2] = d > 0 ? 234 : 78
        data[4 * i + 3] = Math.min(60, Math.abs(d) * 4.6)
      }
    grain.putImageData(pixels, 0, 0)
    repaint()
  }
  sample.src = canvas.clientWidth > canvas.clientHeight ? wideLake : tallLake

  function fill(color, points, alpha = 1) {
    ctx.fillStyle = color
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) {
      const p = points[i]
      if (p.length === 2) ctx.lineTo(...p)
      else if (p.length === 4) ctx.quadraticCurveTo(...p)
      else ctx.bezierCurveTo(...p)
    }
    ctx.closePath()
    ctx.fill()
  }
  // One tapered brush mark with an uneven trailing edge.
  function stroke(color, a, b, width, alpha = 1, bend = 0) {
    const vx = b[0] - a[0],
      vy = b[1] - a[1]
    const length = Math.hypot(vx, vy) || 1
    const nx = (-vy / length) * width,
      ny = (vx / length) * width
    const at = (t, offset) => [a[0] + t * vx + offset * nx, a[1] + t * vy + offset * ny]
    fill(
      color,
      [
        a,
        [...at(0.19, bend + 0.64), ...at(0.64, bend + 0.46), ...b],
        at(0.78, bend * 0.28 - 0.24),
        [...at(0.35, bend - 0.93), ...a],
      ],
      alpha,
    )
  }

  return function paint(target, x, y, size, time, yaw, bank, climb, night) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, edge, edge)
    ctx.setTransform(units, 0, 0, units, edge / 2, edge / 2)
    // Stable variations in length and coverage stay attached to each feather.
    let seed = 612
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const phase = time * 2 * PI * 1.14
    const pulse = 0.04 + 0.9 * smooth((sin(0.98 * time - 1.47) + 0.3) / 0.85)
    const beat = 0.13 + pulse * (0.45 * sin(phase) + 0.06)
    const wrist = pulse * 0.34 * sin(phase - 0.72) - 0.048
    const fold = pulse * 0.13 * (1 + cos(phase))
    const front = cos(yaw),
      side = sin(yaw)
    const paper = night ? '#cedbe0' : '#fff4df'
    const light = night ? '#adbfce' : '#eae7dc'
    const ash = night ? '#859eb4' : '#b6c2c4'
    const slate = night ? '#607c94' : '#8c9faa'
    const ink = night ? '#334f69' : '#395668'
    const navy = night ? '#223950' : '#233e51'
    const gold = night ? '#9ca8ad' : '#c3a174'

    function wing(sign) {
      const far = sign < 0
      const arm = bank * sign * 0.89 - beat
      const hand = arm - wrist
      const upper = far ? ash : light,
        lower = far ? slate : ash
      // Radius and chord form a local coordinate system. Both the shape and
      // the individual brush strokes flex across the wrist on the upstroke.
      function p(r, chord) {
        const a = Math.min(0.5, r),
          b = r - a
        const span = sign * (a * cos(arm) + b * cos(hand) * (1 - 0.77 * fold))
        const height = a * sin(arm) + b * sin(hand)
        const sweep = chord - b * (0.24 + fold)
        return [span * side + front * sweep, height - 0.135 * (sweep * side - span * front)]
      }
      fill(lower, [
        p(0, -0.104),
        [...p(0.11, -0.17), ...p(0.29, -0.114), ...p(0.49, -0.125)],
        [...p(0.6, -0.116), ...p(0.81, -0.06), ...p(0.98, -0.025)],
        [...p(0.75, 0.091), ...p(0.6, 0.132), ...p(0.51, 0.124)],
        [...p(0.31, 0.058), ...p(0.22, 0.104), ...p(0, 0.064)],
      ])
      // Rounded secondaries and longer, splayed dark-tipped primaries.
      for (let i = 0; i < 13; i++) {
        const r = 0.035 + i * 0.038
        const len = 0.134 + 0.022 * random() + 0.019 * cos(i * 0.39)
        stroke(i % 4 === 1 ? upper : lower, p(r + 0.045, 0.05), p(r, -len), 0.056, 0.83, 0.12)
        stroke(light, p(r + 0.027, 0.008), p(r + 0.007, -len * 0.96), 0.013, 0.36)
      }
      for (let i = 0; i < 9; i++) {
        const k = i / 8,
          len = 0.61 + 0.45 * k + 0.014 * random()
        const end = -0.155 + 0.145 * k * k
        const tip = p(len, end)
        const base = p(0.47, 0.002 + k * 0.073)
        stroke(i < 3 ? lower : i < 6 ? ink : navy, base, tip, 0.108, 1, -0.055 * sign)
        stroke(ash, p(0.54, 0.038), p(len - 0.014, end + 0.008), 0.016, 0.56)
        stroke(upper, p(0.39, 0.026), p(0.59 + 0.27 * k, end * 0.63 + 0.014), 0.066, 0.94)
        stroke(paper, p(0.53, 0.059), p(0.59 + 0.25 * k, end * 0.57 + 0.014), 0.015, 0.42)
      }
      // Loosely layered coverts, a narrow band of reflected light at the edge.
      fill(
        upper,
        [
          p(0, 0.04),
          [...p(0.23, 0.096), ...p(0.3, 0.068), ...p(0.5, 0.13)],
          [...p(0.64, 0.153), ...p(0.77, 0.068), ...p(0.86, 0.04)],
          p(0.78, 0.006),
          p(0.72, 0.018),
          p(0.64, -0.011),
          p(0.57, -0.041),
          p(0.48, -0.019),
          p(0.42, -0.035),
          p(0.33, -0.024),
          p(0.28, -0.056),
          p(0.21, -0.048),
          p(0.17, -0.072),
          p(0.09, -0.04),
          p(0.01, -0.063),
        ],
        0.92,
      )
      stroke(far ? light : paper, p(0.015, 0.05), p(0.305, 0.083), 0.045, 0.82, -0.18)
      stroke(paper, p(0.31, 0.071), p(0.52, 0.127), 0.028, 0.76)
      stroke(paper, p(0.47, 0.116), p(0.83, 0.053), 0.038, 0.85, 0.42 * sign)
      stroke(far ? ink : slate, p(0.04, -0.043), p(0.34, -0.11), 0.047, 0.39)
      for (let i = 0; i < 68; i++) {
        const r = 0.038 + random() * 0.635
        const c = 0.093 - random() * 0.187
        const swatch = [light, ash, lower, paper, slate, paper][i % 6]
        stroke(
          swatch,
          p(r, c),
          p(r + random() * 0.078 + 0.036, c - random() * 0.054),
          0.004 + random() * 0.026,
          0.1 + random() * 0.43,
        )
      }
    }

    wing(-1)
    const rump = -0.19 * front,
      head = 0.29 * front
    const tail = -0.415 * front
    const edgeOfTail = (k) => [tail + 0.03 * k * k + (k - 0.5) * side * 0.108, -0.064 + k * 0.19]
    fill(ash, [
      [rump + 0.07, 0.01],
      edgeOfTail(0.014),
      [tail - 0.016, 0.038, ...edgeOfTail(0.97)],
      [rump - 0.002, 0.061],
    ])
    for (let i = 0; i < 8; i++) {
      const k = i / 7
      const end = edgeOfTail(k)
      const tip = [end[0] - 0.013 * sin(PI * k) - 0.005 * sin(12 * k), end[1]]
      fill(i % 3 === 0 ? ash : light, [
        [rump + 0.064, 0.012],
        [end[0] + 0.069, end[1] - 0.018, tip[0], tip[1] - 0.011],
        [tip[0] - 0.008, tip[1] + 0.006, tip[0] + 0.01, tip[1] + 0.009],
        [end[0] + 0.045, end[1] + 0.008, rump + 0.065, 0.029],
      ])
      stroke(i % 2 === 0 ? slate : paper, [rump + 0.06, 0.018], tip, 0.011, 0.64)
    }
    fill(ash, [
      [rump - 0.058, 0.02],
      [-0.128, -0.112, head - 0.107, -0.064, head, -0.087],
      [head + 0.08, -0.107, head + 0.115, -0.047, head + 0.095, -0.012],
      [head + 0.007, -0.012, head - 0.013, 0.076, -0.026, 0.09],
      [-0.126, 0.113, rump + 0.003, 0.033, rump - 0.058, 0.02],
    ])
    stroke(slate, [rump - 0.016, 0.027], [0.096, 0.045], 0.046, 0.64, 0.49)
    stroke(light, [rump - 0.043, 0.007], [head + 0.068, -0.062], 0.116, 0.92)
    for (let i = 0; i < 26; i++) {
      const a = -0.16 + random() * 0.26
      const b = 0.09 * random() - 0.056
      stroke(
        i % 3 === 1 ? ash : paper,
        [a, b],
        [a + 0.034 + random() * 0.097, b - 0.026],
        0.006 + 0.02 * random(),
        0.45,
      )
    }
    fill(paper, [
      [head - 0.106, -0.042],
      [head - 0.03, -0.08, head + 0.033, -0.126, head + 0.095, -0.057],
      [head + 0.12, -0.029, head + 0.069, -0.02],
      [head + 0.024, -0.04, head - 0.046, 0.023, head - 0.098, 0.012],
    ])
    stroke(gold, [head + 0.085, -0.044], [head + 0.184, -0.011], 0.035, 0.94, -0.2)
    stroke(ink, [head + 0.104, -0.032], [head + 0.185, -0.011], 0.009, 0.73, -0.54)
    ctx.fillStyle = navy
    ctx.globalAlpha = 0.93
    ctx.beginPath()
    ctx.arc(head + 0.043, -0.057, 0.0105, 0, PI * 2)
    ctx.fill()
    wing(1)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-atop'
    ctx.drawImage(tooth, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    target.save()
    target.translate(x, y)
    target.rotate(climb + 0.08)
    const span = 2.65 * size * 0.86
    target.globalAlpha *= 0.93
    target.imageSmoothingQuality = 'high'
    target.drawImage(plate, -span / 2, -span / 2, span, span)
    target.restore()
  }
}
