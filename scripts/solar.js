/* Solar system that orbits the particle "Bun" in the hero.
 *
 * Loaded lazily by site.js once the page is idle. No images: every planet
 * surface is painted procedurally into a small texture, then wrapped onto a
 * sphere pixel by pixel each frame, so planets spin, tilt on their real axes
 * and are lit from the Sun (you see phases as they swing behind it).
 *
 * Orbital order, relative periods, axial tilts, spin direction and today's
 * heliocentric longitudes are real. Sizes and distances are compressed so
 * everything fits on one screen.
 */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const YEAR_SECONDS = 20; // one Earth orbit on screen

  // a: semi-major axis (AU), P: orbital period (years), R: radius (km),
  // tilt: axial tilt (deg), rot: sidereal day (Earth days, negative = retrograde),
  // L0: mean longitude at J2000 (deg)
  const PLANETS = [
    { name: 'Mercury', a: 0.387, P: 0.2408, R: 2440, tilt: 0.03, rot: 58.6, L0: 252.25 },
    { name: 'Venus', a: 0.723, P: 0.6152, R: 6052, tilt: 177.4, rot: -243, L0: 181.98 },
    { name: 'Earth', a: 1.0, P: 1.0, R: 6371, tilt: 23.44, rot: 1, L0: 100.46 },
    { name: 'Mars', a: 1.524, P: 1.8808, R: 3390, tilt: 25.19, rot: 1.03, L0: 355.43 },
    { name: 'Jupiter', a: 5.203, P: 11.862, R: 69911, tilt: 3.13, rot: 0.414, L0: 34.4 },
    { name: 'Saturn', a: 9.537, P: 29.457, R: 58232, tilt: 26.73, rot: 0.444, L0: 49.94 },
    { name: 'Uranus', a: 19.19, P: 84.011, R: 25362, tilt: 97.77, rot: -0.718, L0: 313.23 },
    { name: 'Neptune', a: 30.07, P: 164.79, R: 24622, tilt: 28.32, rot: 0.671, L0: 304.88 },
  ];

  const TW = 160, TH = 80;
  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

  // Everything that paints planet surfaces lives in this one function, so it
  // can run inside a Web Worker (via its source text) and never block the page.
  function surfaceKit() {
    const TAU = Math.PI * 2, DEG = Math.PI / 180;
    /* ---------- Noise ---------- */
    function hash(x, y, s) {
      let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }
    // Value noise that wraps horizontally every `wrap` cells (seamless longitude).
    function noise(x, y, s, wrap) {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const x0 = ((xi % wrap) + wrap) % wrap, x1 = (x0 + 1) % wrap;
      const a = hash(x0, yi, s), b = hash(x1, yi, s), c = hash(x0, yi + 1, s), d = hash(x1, yi + 1, s);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    function fbm(u, v, s, base, oct = 4) {
      let f = 0, amp = 0.5, freq = base, norm = 0;
      for (let o = 0; o < oct; o++) {
        f += amp * noise(u * freq, v * freq, s + o * 17, freq);
        norm += amp;
        amp *= 0.5;
        freq *= 2;
      }
      return f / norm;
    }
    const mix = (a, b, t) => a + (b - a) * t;
    const mixc = (c1, c2, t) => [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
    const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
    const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

    /* ---------- Procedural surfaces (equirectangular, TW x TH) ---------- */
    const TW = 160, TH = 80;
    function paint(fn) {
      const data = new Uint8ClampedArray(TW * TH * 3);
      for (let j = 0; j < TH; j++) {
        const v = j / TH; // 0 = north pole
        const lat = (0.5 - v) * Math.PI;
        for (let i = 0; i < TW; i++) {
          const u = i / TW;
          const c = fn(u, v, lat);
          const k = (j * TW + i) * 3;
          data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2];
        }
      }
      return data;
    }
    function bands(lat, list, warp) {
      // list of [latitudeDeg, color] from north to south
      const d = lat / DEG + warp;
      for (let i = 0; i < list.length - 1; i++) {
        const [l0, c0] = list[i], [l1, c1] = list[i + 1];
        if (d <= l0 && d >= l1) return mixc(c0, c1, smooth(0, 1, (l0 - d) / (l0 - l1)));
      }
      return d > list[0][0] ? list[0][1] : list[list.length - 1][1];
    }

    const SURFACES = {
      Mercury: () => {
        const craters = Array.from({ length: 45 }, (_, i) => ({
          u: hash(i, 1, 9), v: 0.12 + hash(i, 2, 9) * 0.76, r: 0.008 + Math.pow(hash(i, 3, 9), 3) * 0.05,
        }));
        return paint((u, v) => {
          let g = 0.42 + fbm(u, v, 3, 6) * 0.35;
          for (const c of craters) {
            if (Math.abs(v - c.v) > c.r * 1.3) continue;
            let du = Math.abs(u - c.u); du = Math.min(du, 1 - du);
            const d = Math.hypot(du * 2, v - c.v) / c.r;
            if (d < 1) g *= 0.78 + 0.18 * d;
            else if (d < 1.25) g *= 1.12;
          }
          return [g * 190, g * 180, g * 168];
        });
      },
      Venus: () => paint((u, v) => {
        const w = fbm(u, v, 11, 3) * 0.5;
        const s = fbm(u * 1.0 + w * 0.25, v * 3 + w, 12, 4);
        const t = 0.55 + s * 0.6;
        return mixc([196, 160, 104], [244, 222, 170], clamp01(t - 0.35));
      }),
      Earth: () => paint((u, v, lat) => {
        const h = fbm(u, v, 21, 3, 5);
        const aLat = Math.abs(lat) / DEG;
        let c;
        if (h > 0.52) {
          const dry = fbm(u, v, 23, 6);
          c = mixc([52, 98, 44], [158, 134, 84], smooth(0.4, 0.7, dry + (aLat < 30 ? 0.15 : 0)));
          c = mixc(c, [110, 104, 92], smooth(0.62, 0.72, h));
        } else {
          c = mixc([8, 28, 74], [24, 78, 140], smooth(0.3, 0.52, h));
        }
        if (aLat > 68 + fbm(u, v, 25, 8) * 10) c = [232, 238, 245];
        const cl = fbm(u * 1.0, v * 1.6, 27, 4, 5);
        return mixc(c, [246, 248, 252], smooth(0.5, 0.72, cl) * 0.92);
      }),
      Mars: () => paint((u, v, lat) => {
        const n = fbm(u, v, 31, 4, 5);
        let c = mixc([120, 52, 30], [204, 110, 64], smooth(0.35, 0.7, n));
        c = mixc(c, [226, 156, 104], smooth(0.62, 0.8, fbm(u, v, 33, 8)) * 0.35);
        if (Math.abs(lat) / DEG > 78 + n * 6) c = [236, 232, 228];
        return c;
      }),
      Jupiter: () => {
        const list = [
          [90, [150, 128, 110]], [62, [176, 150, 120]], [48, [214, 196, 168]], [38, [168, 120, 86]],
          [30, [226, 212, 186]], [20, [186, 128, 88]], [10, [234, 222, 200]], [0, [222, 204, 176]],
          [-8, [236, 224, 202]], [-17, [178, 116, 76]], [-26, [222, 206, 178]], [-36, [176, 134, 100]],
          [-48, [208, 190, 162]], [-62, [170, 146, 120]], [-90, [146, 126, 108]],
        ];
        return paint((u, v, lat) => {
          const warp = (fbm(u, v * 3, 41, 6) - 0.5) * 7;
          let c = bands(lat, list, warp);
          const fine = fbm(u * 2, v * 10, 43, 8, 4);
          c = mixc(c, [255, 248, 236], (fine - 0.5) * 0.25 + 0.05);
          // Great Red Spot
          let du = Math.abs(u - 0.62); du = Math.min(du, 1 - du);
          const d = Math.hypot(du / 0.055, (lat / DEG + 22) / 5.5);
          if (d < 1.2) c = mixc(c, [196, 96, 64], smooth(1.2, 0.5, d) * 0.85);
          return c;
        });
      },
      Saturn: () => {
        const list = [
          [90, [150, 160, 170]], [70, [190, 176, 140]], [50, [222, 200, 150]], [35, [204, 178, 126]],
          [20, [232, 212, 164]], [5, [226, 200, 146]], [-10, [236, 216, 170]], [-25, [210, 184, 132]],
          [-45, [226, 206, 158]], [-70, [196, 178, 140]], [-90, [176, 166, 150]],
        ];
        return paint((u, v, lat) => {
          const warp = (fbm(u, v * 2, 51, 4) - 0.5) * 3;
          const c = bands(lat, list, warp);
          return mixc(c, [255, 246, 220], (fbm(u, v * 12, 53, 6, 3) - 0.5) * 0.12);
        });
      },
      Uranus: () => paint((u, v, lat) => {
        const c = mixc([160, 214, 222], [196, 232, 236], smooth(-0.4, 0.9, Math.sin(lat * 3) * 0.5 + fbm(u, v * 6, 61, 4) * 0.4));
        return Math.abs(lat) / DEG > 70 ? mixc(c, [210, 238, 240], 0.5) : c;
      }),
      Neptune: () => paint((u, v, lat) => {
        let c = mixc([46, 80, 186], [82, 128, 226], smooth(0.3, 0.75, fbm(u, v * 5, 71, 4) + Math.sin(lat * 5) * 0.08));
        let du = Math.abs(u - 0.3); du = Math.min(du, 1 - du);
        const d = Math.hypot(du / 0.05, (lat / DEG + 20) / 4.5);
        if (d < 1) c = mixc(c, [24, 40, 110], smooth(1, 0.4, d));
        const streak = fbm(u * 3, v * 20, 73, 6, 3);
        if (streak > 0.68 && Math.abs(lat / DEG + 28) < 6) c = mixc(c, [236, 244, 255], 0.6);
        return c;
      }),
      Moon: () => paint((u, v) => {
        const g = 0.45 + fbm(u, v, 81, 4) * 0.4 - smooth(0.55, 0.7, fbm(u, v, 83, 3)) * 0.18;
        return [g * 210, g * 208, g * 204];
      }),
    };
    return { SURFACES, TW, TH };
  }

  /* ---------- Sphere renderer ---------- */
  function makeSprite(radiusCss, dpr, tiltDeg) {
    const R = Math.max(2, radiusCss * dpr);
    const size = Math.ceil(R * 2) + 2;
    const c = size / 2;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const cx2 = cv.getContext('2d');
    const img = cx2.createImageData(size, size);
    const idx = [], nxA = [], nyA = [], nzA = [], uA = [], vA = [], aA = [];
    const ct = Math.cos(tiltDeg * DEG), st = Math.sin(tiltDeg * DEG);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const px = (i + 0.5 - c) / R, py = (j + 0.5 - c) / R;
        const d = Math.hypot(px, py);
        if (d > 1 + 1 / R) continue;
        const dd = Math.min(d, 0.9999);
        const nx = d ? (px / d) * dd : 0, ny = d ? (-py / d) * dd : 0;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        // Tilt the spin axis in the picture plane.
        const tx = nx * ct + ny * st, ty = -nx * st + ny * ct;
        const lat = Math.asin(Math.max(-1, Math.min(1, ty)));
        const lon = Math.atan2(tx, nz);
        idx.push((j * size + i) * 4);
        nxA.push(nx); nyA.push(ny); nzA.push(nz);
        uA.push(lon / TAU + 0.5);
        vA.push(clamp01(0.5 - lat / Math.PI));
        aA.push(clamp01((1 - d) * R + 0.5));
      }
    }
    return {
      cv, cx2, img, size, R,
      idx: Int32Array.from(idx), nx: Float32Array.from(nxA), ny: Float32Array.from(nyA), nz: Float32Array.from(nzA),
      u: Float32Array.from(uA), v: Float32Array.from(vA), a: Float32Array.from(aA),
    };
  }

  function renderSphere(sp, tex, spin, L, opts) {
    const { idx, nx, ny, nz, u, v, a, img } = sp;
    const d = img.data;
    const lx = L[0], ly = L[1], lz = L[2];
    const amb = opts.ambient, rim = opts.atmo;
    for (let k = 0; k < idx.length; k++) {
      let uu = u[k] + spin;
      uu -= Math.floor(uu);
      const ti = ((Math.min(TH - 1, (v[k] * TH) | 0) * TW) + ((uu * TW) | 0)) * 3;
      const ndl = nx[k] * lx + ny[k] * ly + nz[k] * lz;
      const lit = ndl > 0 ? ndl : 0;
      // soft terminator + limb darkening
      const shade = amb + Math.pow(lit, 0.85) * (0.82 + 0.18 * nz[k]);
      let r = tex[ti] * shade, g = tex[ti + 1] * shade, b = tex[ti + 2] * shade;
      if (rim) {
        const edge = Math.pow(1 - nz[k], 3) * (0.25 + lit);
        r += rim[0] * edge; g += rim[1] * edge; b += rim[2] * edge;
      }
      const o = idx[k];
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a[k] * 255;
    }
    sp.cx2.putImageData(img, 0, 0);
  }

  /* ---------- System ---------- */
  // Paint every surface off the main thread when a Worker is available,
  // otherwise one planet per idle slice so no single task runs long.
  function loadTextures(done) {
    const names = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Moon'];
    const fallback = () => {
      const kit = surfaceKit();
      const out = {};
      let i = 0;
      const next = () => {
        const name = names[i++];
        out[name] = kit.SURFACES[name]();
        if (i < names.length) (window.requestIdleCallback || setTimeout)(next);
        else done(out);
      };
      next();
    };
    try {
      const src = `const kit=(${surfaceKit.toString()})();onmessage=()=>{const out={},buf=[];for(const k of Object.keys(kit.SURFACES)){out[k]=kit.SURFACES[k]();buf.push(out[k].buffer);}postMessage(out,buf);};`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const worker = new Worker(url);
      let settled = false;
      const finish = (out) => { if (settled) return; settled = true; worker.terminate(); URL.revokeObjectURL(url); out ? done(out) : fallback(); };
      worker.onmessage = (e) => finish(e.data);
      worker.onerror = () => finish(null);
      setTimeout(() => finish(null), 6000);
      worker.postMessage(0);
    } catch (err) {
      fallback();
    }
  }

  function create(onReady) {
    const textures = {};
    let ready = false, readyAt = 0;

    const daysSinceJ2000 = (Date.now() - Date.UTC(2000, 0, 1, 12)) / 86400000;
    const sMin = Math.sqrt(PLANETS[0].a), sMax = Math.sqrt(PLANETS[PLANETS.length - 1].a);
    const planets = PLANETS.map((p) => ({
      ...p,
      phase0: (p.L0 + (360 * daysSinceJ2000) / (365.25 * p.P)) * DEG,
      norm: (Math.sqrt(p.a) - sMin) / (sMax - sMin),
      size: Math.sqrt(p.R / 6371),
      spinRate: Math.sign(p.rot) * Math.min(0.5, 0.12 / Math.abs(p.rot)), // turns per second
      tex: null,
      opts: {
        ambient: 0.1,
        atmo: p.name === 'Earth' ? [70, 130, 255] : p.name === 'Venus' ? [120, 100, 60] : p.name === 'Neptune' || p.name === 'Uranus' ? [60, 110, 160] : null,
      },
    }));
    const moon = { tex: null, opts: { ambient: 0.08, atmo: null } };
    loadTextures((t) => {
      Object.assign(textures, t);
      for (const p of planets) p.tex = textures[p.name];
      moon.tex = textures.Moon;
      ready = true;
      readyAt = tSec;
      if (onReady) onReady();
    });

    let W = 0, H = 0, cx = 0, cy = 0, dpr = 1, sunR = 40, elev = 0.3, rot = -0.08, stars = [];
    const cosE = () => Math.cos(Math.asin(elev));

    function layout(w, h, centerX, centerY, wordSize, ratio) {
      W = w; H = h; cx = centerX; cy = centerY; dpr = ratio;
      const small = W < 720;
      const S = Math.max(0.62, Math.min(1.25, W / 1440));
      sunR = Math.max(16, wordSize * 0.12);
      elev = small ? 0.34 : 0.28;
      const inner = small ? 0.2 : 0.13, outer = small ? 0.47 : 0.46;
      for (const p of planets) {
        p.rx = W * (inner + (outer - inner) * p.norm);
        p.r = Math.max(p.name === 'Mercury' ? 2.2 : 2.6, 6.6 * S * p.size);
        p.sprite = makeSprite(p.r, dpr, p.tilt);
      }
      const earth = planets[2];
      moon.r = Math.max(1.3, earth.r * 0.27);
      moon.dist = earth.r * 2.6;
      moon.sprite = makeSprite(moon.r, dpr, 6.7);

      const count = Math.round(Math.min(420, (W * H) / 3600));
      stars = Array.from({ length: count }, (_, i) => {
        const big = hash(i, 4, 5) > 0.93;
        const tint = hash(i, 5, 5);
        return {
          x: hash(i, 1, 5) * W, y: hash(i, 2, 5) * H,
          s: big ? 1.6 : 0.6 + hash(i, 3, 5) * 0.8,
          a: 0.25 + hash(i, 6, 5) * 0.65,
          ph: hash(i, 7, 5) * TAU,
          c: tint > 0.85 ? '#ffd9b0' : tint > 0.7 ? '#cfe0ff' : '#ffffff',
        };
      });
    }

    function place(p, years) {
      const th = p.phase0 + (TAU * years) / p.P;
      const ox = Math.cos(th) * p.rx, oz = Math.sin(th) * p.rx; // orbit plane, oz toward viewer
      const sx = ox, sy = oz * elev;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      p.x = cx + sx * cr - sy * sr;
      p.y = cy + sx * sr + sy * cr;
      p.z = Math.sin(th);
      p.th = th;
      // Direction to the Sun in view space (x right, y up, z toward viewer).
      const L = [-ox, oz * elev, -oz * cosE()];
      const n = Math.hypot(L[0], L[1], L[2]) || 1;
      p.L = [L[0] / n, L[1] / n, L[2] / n];
      p.scale = 1 + 0.1 * p.z;
    }

    function drawOrbit(ctx, p) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, p.rx, p.rx * elev, rot, 0, TAU);
      ctx.stroke();
    }

    // "Bun" is the star at the centre: draw only its light, a warm corona behind the letters.
    function drawSun(ctx, t) {
      const pulse = 1 + Math.sin(t * 0.7) * 0.04;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, sunR * 7 * pulse);
      g.addColorStop(0, 'rgba(255,214,150,0.30)');
      g.addColorStop(0.18, 'rgba(255,170,90,0.16)');
      g.addColorStop(0.5, 'rgba(255,130,70,0.05)');
      g.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - sunR * 7.5, cy - sunR * 7.5, sunR * 15, sunR * 15);
    }

    function drawSaturnRings(ctx, p, half) {
      // Ring opening changes over Saturn's year, like the real ring-plane crossings.
      const open = 0.1 + 0.32 * Math.abs(Math.cos(p.th * 0.5 + 0.6)) + elev * 0.3;
      const ang = rot - 0.42;
      const R = p.r * p.scale;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.beginPath();
      if (half === 'back') ctx.rect(-R * 3, -R * 3, R * 6, R * 3);
      else ctx.rect(-R * 3, 0, R * 6, R * 3);
      ctx.clip();
      const lit = 0.45 + 0.55 * Math.max(0, -p.L[2] * 0.5 + 0.5);
      const rings = [
        [1.24, 1.52, `rgba(150,136,112,${0.35 * lit})`],
        [1.53, 1.94, `rgba(232,214,176,${0.9 * lit})`],
        [2.02, 2.26, `rgba(206,188,152,${0.72 * lit})`],
      ];
      for (const [r0, r1, col] of rings) {
        ctx.beginPath();
        ctx.ellipse(0, 0, R * r1, R * r1 * open, 0, 0, TAU);
        ctx.ellipse(0, 0, R * r0, R * r0 * open, 0, 0, TAU, true);
        ctx.fillStyle = col;
        ctx.fill('evenodd');
      }
      ctx.restore();
    }

    function drawPlanet(ctx, p, t) {
      renderSphere(p.sprite, p.tex, t * p.spinRate, p.L, p.opts);
      if (p.name === 'Saturn') drawSaturnRings(ctx, p, 'back');
      const R = p.r * p.scale;
      ctx.drawImage(p.sprite.cv, p.x - R - 1 / dpr, p.y - R - 1 / dpr, R * 2 + 2 / dpr, R * 2 + 2 / dpr);
      if (p.name === 'Saturn') drawSaturnRings(ctx, p, 'front');
    }

    function drawMoon(ctx, earth, years, t, front) {
      const ph = (TAU * years) / 0.0748;
      const mz = Math.sin(ph);
      if ((mz > 0) !== front) return;
      moon.x = earth.x + Math.cos(ph) * moon.dist;
      moon.y = earth.y + Math.sin(ph) * moon.dist * elev;
      renderSphere(moon.sprite, moon.tex, t * 0.02, earth.L, moon.opts);
      const R = moon.r;
      ctx.drawImage(moon.sprite.cv, moon.x - R, moon.y - R, R * 2, R * 2);
    }

    let years = 0, tSec = 0, stillFrame = false;
    function drawBack(ctx, t, still) {
      tSec = t;
      stillFrame = !!still;
      years = still ? 0 : t / YEAR_SECONDS;
      // stars
      for (const s of stars) {
        ctx.globalAlpha = still ? s.a : s.a * (0.65 + 0.35 * Math.sin(t * 1.3 + s.ph));
        ctx.fillStyle = s.c;
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }
      ctx.globalAlpha = 1;
      // orbits
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      for (const p of planets) { place(p, years); drawOrbit(ctx, p); }
      planets.sort((a, b) => a.z - b.z);
      for (const p of planets) if (p.z < 0) drawBody(ctx, p);
      drawSun(ctx, t);
    }
    function drawBody(ctx, p) {
      if (!ready) return;
      ctx.globalAlpha = Math.min(1, (tSec - readyAt) / 1.2 + (stillFrame ? 1 : 0));
      const isEarth = p.name === 'Earth';
      if (isEarth) drawMoon(ctx, p, years, tSec, false);
      drawPlanet(ctx, p, tSec);
      if (isEarth) drawMoon(ctx, p, years, tSec, true);
      ctx.globalAlpha = 1;
    }
    function drawFront(ctx) {
      for (const p of planets) if (p.z >= 0) drawBody(ctx, p);
    }

    return { layout, drawBack, drawFront };
  }

  window.BunSolar = { create };
})();
