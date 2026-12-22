// Quality changes only the drawing buffer and decoration. The CSS viewport,
// HUD, camera aspect, race clock and 60 Hz simulation stay independent.
export const modes = ['Auto', 'High', 'Performance']
const scales = [1, 0.91, 0.82, 0.74, 0.66, 0.59, 0.53]
const low = scales.length - 1
const last = low + 2

export class Graphics {
  constructor(view) {
    this.view = view
    this.mode = 'Auto'
    this.level = 0
    this.delay = 15
    this.reset()
  }
  reset() {
    this.good = this.age = this.window = this.frames = this.late = 0
  }
  set(mode) {
    if (!modes.includes(mode) || this.mode === mode) return
    this.probe = false
    this.mode = mode
    this.delay = 15
    this.change(mode === 'Performance' ? last : 0)
  }
  ratio(w, h, dpr, level = this.level) {
    const area = w * h,
      full = Math.min(dpr, Math.sqrt(this.view.pixelCap / area))
    const lines = this.view.looks.ratio(w, h, full)
    if (lines) return lines // the look has fixed lines: the modes only thin out decoration then
    if (!level) return full
    const native = area * full * full
    const target =
      this.mode === 'Performance'
        ? Math.min(960000, native * 0.55)
        : native * scales[Math.min(level, low)] ** 2
    // Never supersample a small screen or shrink the short edge below 360.
    const floor = area * (360 / Math.min(w, h)) ** 2
    return Math.min(full, Math.sqrt(Math.max(floor, target) / area))
  }
  detail() {
    const v = this.view,
      lean = this.level > low
    v.post.on = this.level < last
    if (!v.race) return
    v.scene.userData.lean = lean
    v.effects.density = lean ? 0.48 : 1
    // Keep every contact shadow and the player's projected shadow.
    for (let i = 1; i < v.cars.length; i++) v.cars[i].sunShadow.visible = !lean
  }
  change(n) {
    const v = this.view
    this.level = n
    this.reset()
    this.detail()
    if (v.gl.getPixelRatio() !== this.ratio(v.w, v.h, devicePixelRatio)) v.resize()
  }
  step(dir) {
    // Several steps can coincide at the minimum resolution on a phone.
    const { w, h, gl } = this.view
    let n = this.level + dir
    while (
      n > 0 &&
      n <= low &&
      this.level <= low &&
      this.ratio(w, h, devicePixelRatio, n) === gl.getPixelRatio()
    )
      n += dir
    this.change(n)
  }
  sample(dt) {
    if (this.mode !== 'Auto' || dt <= 0) return
    // Ignore the cost of reallocating the buffer and a lone slow frame.
    this.age += dt
    if (this.age < 0.16) return
    this.window += Math.min(dt, 0.065)
    this.frames++
    if (dt > 0.019) this.late++
    if (this.window < 0.72) return
    const mean = this.window / this.frames,
      late = this.late / this.frames
    this.window = this.frames = this.late = 0
    if (mean > 0.0195 && late > 0.14 && this.level < last) {
      // Failed recovery probes back off. Never bounce at a threshold.
      if (this.probe && this.age < 6) this.delay = Math.min(65, this.delay * 2)
      this.probe = false
      this.step(1)
    } else if (mean < 0.01725 && late < 0.04 && this.level) {
      if (++this.good < this.delay) return
      if (this.age > 40) this.delay = 15
      this.probe = true
      this.step(-1)
    } else this.good = 0
  }
}
