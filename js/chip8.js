// arcadeOS built-in CHIP-8 virtual machine.
// A small, self-contained interpreter so the site has playable games with zero downloads.

const FONT = [
  0xF0,0x90,0x90,0x90,0xF0, 0x20,0x60,0x20,0x20,0x70, 0xF0,0x10,0xF0,0x80,0xF0, 0xF0,0x10,0xF0,0x10,0xF0,
  0x90,0x90,0xF0,0x10,0x10, 0xF0,0x80,0xF0,0x10,0xF0, 0xF0,0x80,0xF0,0x90,0xF0, 0xF0,0x10,0x20,0x40,0x40,
  0xF0,0x90,0xF0,0x90,0xF0, 0xF0,0x90,0xF0,0x10,0xF0, 0xF0,0x90,0xF0,0x90,0x90, 0xE0,0x90,0xE0,0x90,0xE0,
  0xF0,0x80,0x80,0x80,0xF0, 0xE0,0x90,0x90,0x90,0xE0, 0xF0,0x80,0xF0,0x80,0xF0, 0xF0,0x80,0xF0,0x80,0x80,
];

// CHIP-8 hex keypad -> keyboard. Arrow keys mirror the common 5/7/8/9 movement keys.
const KEYMAP = {
  Digit1: 0x1, Digit2: 0x2, Digit3: 0x3, Digit4: 0xC,
  KeyQ: 0x4, KeyW: 0x5, KeyE: 0x6, KeyR: 0xD,
  KeyA: 0x7, KeyS: 0x8, KeyD: 0x9, KeyF: 0xE,
  KeyZ: 0xA, KeyX: 0x0, KeyC: 0xB, KeyV: 0xF,
  ArrowUp: 0x5, ArrowDown: 0x8, ArrowLeft: 0x7, ArrowRight: 0x9, Space: 0x6,
};

export class Chip8 {
  constructor(canvas, { color = '#33ff66', bg = '#020a04', speed = 12 } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.color = color;
    this.bg = bg;
    this.speed = speed; // instructions per frame
    this.running = false;
    this.audio = null;
    this._onKeyDown = (e) => this._key(e, true);
    this._onKeyUp = (e) => this._key(e, false);
  }

  load(bytes) {
    this.mem = new Uint8Array(4096);
    this.mem.set(FONT, 0x50);
    this.mem.set(bytes, 0x200);
    this.v = new Uint8Array(16);
    this.stack = [];
    this.i = 0;
    this.pc = 0x200;
    this.dt = 0;
    this.st = 0;
    this.keys = new Array(16).fill(false);
    this.waitKey = -1;
    this.display = new Uint8Array(64 * 32);
  }

  start() {
    this.running = true;
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    const frame = () => {
      if (!this.running) return;
      for (let n = 0; n < this.speed && this.waitKey < 0; n++) this.step();
      if (this.dt > 0) this.dt--;
      if (this.st > 0) { this.st--; this._beep(true); } else this._beep(false);
      this.render();
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this._beep(false);
    if (this.audio) { this.audio.ctx.close(); this.audio = null; }
  }

  // Lets on-screen buttons press keypad keys.
  press(k, down) {
    if (down && this.waitKey >= 0) { this.v[this.waitKey] = k; this.waitKey = -1; }
    this.keys[k] = down;
  }

  _key(e, down) {
    const k = KEYMAP[e.code];
    if (k === undefined) return;
    e.preventDefault();
    this.press(k, down);
  }

  _beep(on) {
    if (on && !this.audio) {
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 440;
        gain.gain.value = 0;
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        this.audio = { ctx, gain };
      } catch { return; }
    }
    if (this.audio) this.audio.gain.gain.value = on ? 0.04 : 0;
  }

  render() {
    const { ctx, canvas } = this;
    const sx = canvas.width / 64, sy = canvas.height / 32;
    ctx.fillStyle = this.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 8;
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 64; x++)
        if (this.display[y * 64 + x]) ctx.fillRect(x * sx, y * sy, sx - 1, sy - 1);
    ctx.shadowBlur = 0;
  }

  step() {
    const m = this.mem, v = this.v;
    const op = (m[this.pc] << 8) | m[this.pc + 1];
    this.pc = (this.pc + 2) & 0xFFF;
    const x = (op >> 8) & 0xF, y = (op >> 4) & 0xF;
    const n = op & 0xF, nn = op & 0xFF, nnn = op & 0xFFF;

    switch (op >> 12) {
      case 0x0:
        if (op === 0x00E0) this.display.fill(0);
        else if (op === 0x00EE) this.pc = this.stack.pop() ?? 0x200;
        break;
      case 0x1: this.pc = nnn; break;
      case 0x2: this.stack.push(this.pc); this.pc = nnn; break;
      case 0x3: if (v[x] === nn) this.pc += 2; break;
      case 0x4: if (v[x] !== nn) this.pc += 2; break;
      case 0x5: if (v[x] === v[y]) this.pc += 2; break;
      case 0x6: v[x] = nn; break;
      case 0x7: v[x] = (v[x] + nn) & 0xFF; break;
      case 0x8: {
        const a = v[x], b = v[y];
        switch (n) {
          case 0x0: v[x] = b; break;
          case 0x1: v[x] = a | b; v[0xF] = 0; break;
          case 0x2: v[x] = a & b; v[0xF] = 0; break;
          case 0x3: v[x] = a ^ b; v[0xF] = 0; break;
          case 0x4: v[x] = (a + b) & 0xFF; v[0xF] = a + b > 0xFF ? 1 : 0; break;
          case 0x5: v[x] = (a - b) & 0xFF; v[0xF] = a >= b ? 1 : 0; break;
          case 0x6: v[x] = b >> 1; v[0xF] = b & 1; break;
          case 0x7: v[x] = (b - a) & 0xFF; v[0xF] = b >= a ? 1 : 0; break;
          case 0xE: v[x] = (b << 1) & 0xFF; v[0xF] = b >> 7; break;
        }
        break;
      }
      case 0x9: if (v[x] !== v[y]) this.pc += 2; break;
      case 0xA: this.i = nnn; break;
      case 0xB: this.pc = (nnn + v[0]) & 0xFFF; break;
      case 0xC: v[x] = Math.floor(Math.random() * 256) & nn; break;
      case 0xD: {
        const px = v[x] % 64, py = v[y] % 32;
        v[0xF] = 0;
        for (let row = 0; row < n; row++) {
          const yy = py + row;
          if (yy >= 32) break;
          const bits = m[(this.i + row) & 0xFFF];
          for (let col = 0; col < 8; col++) {
            const xx = px + col;
            if (xx >= 64) break;
            if (bits & (0x80 >> col)) {
              const idx = yy * 64 + xx;
              if (this.display[idx]) v[0xF] = 1;
              this.display[idx] ^= 1;
            }
          }
        }
        break;
      }
      case 0xE:
        if (nn === 0x9E && this.keys[v[x] & 0xF]) this.pc += 2;
        else if (nn === 0xA1 && !this.keys[v[x] & 0xF]) this.pc += 2;
        break;
      case 0xF:
        switch (nn) {
          case 0x07: v[x] = this.dt; break;
          case 0x0A: this.waitKey = x; break;
          case 0x15: this.dt = v[x]; break;
          case 0x18: this.st = v[x]; break;
          case 0x1E: this.i = (this.i + v[x]) & 0xFFF; break;
          case 0x29: this.i = 0x50 + (v[x] & 0xF) * 5; break;
          case 0x33: m[this.i] = Math.floor(v[x] / 100); m[this.i + 1] = Math.floor(v[x] / 10) % 10; m[this.i + 2] = v[x] % 10; break;
          case 0x55: for (let r = 0; r <= x; r++) m[(this.i + r) & 0xFFF] = v[r]; break;
          case 0x65: for (let r = 0; r <= x; r++) v[r] = m[(this.i + r) & 0xFFF]; break;
        }
        break;
    }
  }
}
