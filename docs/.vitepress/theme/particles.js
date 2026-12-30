// Sample each half of the actual wordmark, including the italic cut and kerning.
// Keep the original text in the DOM for selection-independent accessible rendering.
export function makeLetters(canvas, word, pending) {
  let frame = 0,
    sequence = 0,
    alive = true
  const ctx = canvas.getContext('2d')
  function finish() {
    sequence++
    cancelAnimationFrame(frame)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    word.style.opacity = '1'
    canvas.hidden = true
    pending(false)
  }
  async function play() {
    const id = ++sequence
    cancelAnimationFrame(frame)
    try {
      const font = getComputedStyle(word).fontSize
      await Promise.race([
        Promise.all([
          document.fonts.load('400 ' + font + ' "Instrument Serif"'),
          document.fonts.load('italic 400 ' + font + ' "Instrument Serif"'),
        ]),
        new Promise((resolve) => setTimeout(resolve, 850)),
      ])
      if (id !== sequence || !alive) return
      const box = word.getBoundingClientRect()
      const padX = Math.round(box.width * 0.38),
        padY = Math.round(box.height * 1.65)
      const w = Math.ceil(box.width + 2 * padX),
        h = Math.ceil(box.height + 2 * padY)
      if (!box.width || !box.height) return finish()
      const dpr = Math.min(2, devicePixelRatio || 1)
      canvas.width = w * dpr
      canvas.height = h * dpr
      Object.assign(canvas.style, {
        width: w + 'px',
        height: h + 'px',
        left: -padX + 'px',
        top: -padY + 'px',
      })
      const mask = document.createElement('canvas')
      mask.width = Math.ceil(box.width + 40)
      mask.height = Math.ceil(box.height + 24)
      const ink = mask.getContext('2d', { willReadFrequently: true })
      const base = word.querySelector('i').getBoundingClientRect().top - box.top + 12
      for (const element of word.querySelectorAll('span,em')) {
        const style = getComputedStyle(element),
          r = element.getBoundingClientRect()
        ink.font = style.fontStyle + ' 400 ' + font + ' "Instrument Serif"'
        ink.letterSpacing = style.letterSpacing
        ink.save()
        ink.translate(r.left - box.left + 20, base)
        ink.scale(r.width / ink.measureText(element.textContent).width, 1)
        ink.fillText(element.textContent, 0, 0)
        ink.restore()
      }
      const a = ink.getImageData(0, 0, mask.width, mask.height).data
      const step = Math.max(2, Math.round(box.width / 210)),
        points = []
      for (let y = 0; y < mask.height; y += step)
        for (let x = 0; x < mask.width; x += step) {
          if (a[(y * mask.width + x) * 4 + 3] < 80) continue
          const u = (x - 20) / box.width
          const spin = Math.random() * Math.PI * 2,
            spread = 0.2 + Math.random() ** 1.5
          points.push({
            x: x + padX - 20,
            y: y + padY - 12,
            dx: Math.cos(spin) * spread * box.width * 0.39,
            dy: Math.sin(spin) * spread * box.height * 1.24,
            phase: u * 0.34 + Math.random() * 0.16,
            swirl: Math.random() * box.height * 0.58,
            tint: Math.random() > 0.82 ? '#ffefb6' : Math.random() > 0.6 ? '#bce3e8' : '#fffffa',
            sz: step * (0.48 + Math.random() * 0.62),
          })
        }
      if (!points.length) return finish()
      pending(true)
      word.style.opacity = '0.055'
      canvas.hidden = false
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const start = performance.now(),
        unit = (x) => Math.min(1, Math.max(0, x))
      function draw(now) {
        if (!alive || id !== sequence) return
        const t = Math.max(0, (now - start) / 2320)
        ctx.clearRect(0, 0, w, h)
        if (t >= 1) {
          finish()
          return
        }
        const reveal = unit((t - 0.66) / 0.32)
        word.style.opacity = String(0.055 + 0.945 * reveal * reveal * (3 - 2 * reveal))
        for (const p of points) {
          const k = unit((t - p.phase * 0.77) / 0.58)
          const left = (1 - k) ** 2.7,
            turn = Math.sin(k * Math.PI) * left
          ctx.globalAlpha =
            (1 - reveal) * (0.23 + 0.77 * unit(t * 4)) * (0.42 + 0.58 * unit(k * 3.2))
          ctx.fillStyle = k > 0.78 ? '#fcfff9' : p.tint
          const size = p.sz + (step * 1.03 - p.sz) * k
          ctx.fillRect(
            p.x + p.dx * left - p.dy * 0.45 * turn - size / 2,
            p.y + p.dy * left - p.swirl * turn - size / 2,
            size,
            size,
          )
        }
        ctx.globalAlpha = 1
        frame = requestAnimationFrame(draw)
      }
      frame = requestAnimationFrame(draw)
    } catch {
      if (id === sequence) finish()
    }
  }
  window.addEventListener('resize', finish)
  return {
    play,
    finish,
    destroy() {
      alive = false
      finish()
      window.removeEventListener('resize', finish)
    },
  }
}
