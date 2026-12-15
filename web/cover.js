import { gem } from "./gem.js";
import { rng } from "../src/code.mjs";

const TAU = 2 * Math.PI;
const cap = (n, lo, hi) => Math.min(hi, Math.max(n, lo));

// Every large point in the orbital field is sampled from the input image.
export function cover(container, packet, photo, reduced) {
  const display = container.querySelector(".display"),
    particles = container.querySelector(".particles");
  const solid = container.querySelector(".solid"),
    still = container.querySelector(".still");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  reduced = motion.matches;
  let renderer,
    stopped = false;
  function initSolid() {
    try {
      renderer = gem(solid, packet.model);
    } catch {
      renderer = null;
    }
    if (!renderer) return fallback();
    solid.hidden = false;
    still.hidden = true;
    display.classList.remove("flat");
  }
  function fallback(event) {
    // Allow the browser to restore a lost context; show the packaged image meanwhile.
    event?.preventDefault();
    renderer = null;
    solid.hidden = true;
    if (!still.hasAttribute("src")) still.src = packet.fallback;
    still.hidden = false;
    display.classList.add("flat");
  }
  function restore() {
    if (stopped) return;
    initSolid();
    sync();
  }
  solid.addEventListener("webglcontextlost", fallback);
  solid.addEventListener("webglcontextrestored", restore);
  initSolid();
  const ctx = particles.getContext("2d"),
    random = rng(2142);
  const stars = packet.areas.map((a, i) => {
    const angle = random() * TAU;
    const arm = i % 3,
      disk = arm === 0;
    const radius = (disk ? 0.48 : 0.56) + Math.pow(random(), 1.5) * (disk ? 0.53 : 0.36);
    const offset = (random() - 0.5) * (random() * 0.22 + 0.06);
    const scale = Math.pow(random(), 4);
    return {
      a,
      angle,
      arm,
      radius,
      offset,
      scale,
      bias: random(),
      speed: (disk ? 1 : -1) * (0.035 + 0.045 * random()),
    };
  });
  const dust = Array.from({ length: matchMedia("(pointer: coarse)").matches ? 410 : 820 }, () => [
    random(),
    random(),
    random(),
  ]);
  const glow = document.createElement("canvas");
  glow.width = glow.height = 80;
  const g = glow.getContext("2d");
  if (g) {
    const h = g.createRadialGradient(40, 40, 0, 40, 40, 40);
    h.addColorStop(0, "#fff");
    h.addColorStop(0.07, "#ffe6f8");
    h.addColorStop(0.12, "#ff64ac");
    h.addColorStop(0.3, "#fc197c77");
    h.addColorStop(1, "#fd006400");
    g.fillStyle = h;
    g.fillRect(0, 0, 80, 80);
  }

  let width,
    height,
    dpr,
    frame = null,
    last = null,
    current = 0,
    lastInput = 0,
    suspended = false,
    visible = true;
  const started = performance.now();
  let drag = null,
    dx = 0,
    dy = 0,
    yaw = 0,
    pitch = 0,
    mx = 0,
    my = 0,
    tx = 0,
    ty = 0;
  function size() {
    if (!canPaint()) return;
    width = display.offsetWidth;
    height = display.offsetHeight;
    if (!width || !height) return;
    // Bound the full particle buffer even on tall, high-DPI screens.
    dpr = Math.min(1.5, devicePixelRatio, 1600 / Math.max(width, height));
    const pw = Math.round(width * dpr),
      ph = Math.round(height * dpr);
    const side = Math.min(1280, Math.round(solid.clientWidth * Math.min(2, devicePixelRatio * 1.5)));
    if (particles.width !== pw) particles.width = pw;
    if (particles.height !== ph) particles.height = ph;
    if (renderer && (solid.width !== side || solid.height !== side)) solid.width = solid.height = side;
    paint(current);
  }
  const observer = new ResizeObserver(size);
  observer.observe(display);
  const inView = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === visible) return;
    visible = entry.isIntersecting;
    sync();
  });
  inView.observe(display);
  function paint(t) {
    if (!width) return;
    const w = width,
      h = height,
      u = Math.min(w, h);
    const centerX = w * 0.5,
      centerY = h * 0.5;
    const roll = -0.13 + Math.sin(0.41 * t) * 0.047 + mx * 0.05;
    const rotX = 0.22 + Math.sin(0.56 * t) * 0.065 + pitch - my * 0.24,
      rotY = -0.36 + 0.13 * Math.sin(0.48 * t) + mx * 0.29 + yaw;
    if (renderer) renderer(t, rotX, rotY, roll);
    else
      still.style.transform = `perspective(800px) rotateY(${Math.sin(rotY) * 21}deg) rotateX(${Math.sin(rotX) * -14}deg) rotate(${roll * 0.35}rad)`;
    const y = Math.sin(0.88 * t) * u * 0.012;
    solid.style.translate = still.style.translate = `0 ${y}px`;
    if (!ctx || !g) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(centerX + mx * u * 0.04, centerY + my * u * 0.04);
    ctx.globalCompositeOperation = "lighter";
    for (const [x, y, s] of dust) {
      ctx.fillStyle = s > 0.92 ? "#f1dfeb" : "#fa72b3";
      ctx.globalAlpha = (0.14 + 0.59 * s) * (0.72 + 0.28 * Math.sin(1.2 * t + 234 * x));
      ctx.fillRect(
        (x - 0.5) * w + Math.cos(t * 0.15 + x * 14) * 7,
        (y - 0.5) * h + Math.sin(t * 0.13 + y * 16) * 6,
        0.4 + 1.1 * s,
        0.4 + 1.1 * s,
      );
    }
    const radii = [0.572, 0.652, 0.707],
      slopes = [-0.43, 0.86, -0.92],
      tilts = [0.37, 0.64, 0.86];
    for (let i = 0; i < 3; i++) {
      const r = u * radii[i],
        s = slopes[i] + 0.055 * Math.cos(t * 0.21 + i) + mx * 0.065;
      const tilt = tilts[i] + my * 0.04;
      ctx.save();
      ctx.rotate(s);
      for (const offset of [0, 0.014]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r + offset * u, r * tilt, 0, 0, TAU);
        ctx.strokeStyle = i === 0 ? "#ff66aa" : "#f858aa";
        ctx.globalAlpha = offset ? 0.19 : 0.39;
        ctx.lineWidth = 0.68;
        if (offset) ctx.setLineDash([1, 7]);
        ctx.stroke();
      }
      for (let k = 0; k < 4; k++) {
        const angle = ((k + i * 0.4) * TAU) / 4 + (i % 2 ? 1 : -1) * t * 0.082;
        const x = r * Math.cos(angle),
          y = r * tilt * Math.sin(angle),
          rad = (k % 2 ? 0.015 : 0.024) * u;
        ctx.globalAlpha = k % 2 ? 0.8 : 0.95;
        ctx.drawImage(glow, x - rad, y - rad, 2 * rad, 2 * rad);
      }
      ctx.restore();
    }
    const angular = yaw * 0.18;
    const axis = slopes.map((s, i) => s + 0.055 * Math.cos(t * 0.21 + i) + mx * 0.065);
    const c = axis.map(Math.cos),
      sn = axis.map(Math.sin);
    for (const { a, angle, arm, radius, offset, scale, bias, speed } of stars) {
      const az = angle + t * speed + angular;
      const vx = Math.cos(az),
        vz = Math.sin(az);
      const depth = vz * (1 - tilts[arm]);
      const rad = radius * (0.78 + 0.22 * depth);
      const x = rad * vx,
        y = rad * vz * (tilts[arm] + my * 0.04) + offset;
      const px = u * (x * c[arm] - y * sn[arm] + mx * 0.024 * depth);
      const py = u * (y * c[arm] + x * sn[arm] + my * 0.052 * depth);
      if (Math.abs(px) > w * 0.52 || Math.abs(py) > h * 0.52) continue;
      const size = Math.max(1.5, u * (0.002 + 0.013 * scale + 0.005 * bias) * (1 + depth * 0.86));
      const fade = cap((Math.hypot(px, py) / u - 0.21) / 0.16, 0, 1);
      ctx.globalAlpha = cap((0.13 + 0.74 * scale + 0.15 * bias) * (0.94 + 0.68 * depth) * fade, 0, 0.92);
      if (size < 3 || !photo.complete || !photo.naturalWidth) {
        ctx.fillStyle = "#ff68a5";
        ctx.fillRect(px, py, size * 0.55, size * 0.55);
      } else {
        ctx.drawImage(
          photo,
          a[0],
          a[1],
          a[2],
          a[3],
          px - size / 2,
          py - size / 2,
          size,
          (size * a[3]) / a[2],
        );
      }
    }
    ctx.restore();
  }
  function canPaint() {
    return !stopped && !document.hidden && !suspended && visible;
  }
  function wake() {
    if (frame === null && canPaint()) frame = requestAnimationFrame(step);
  }
  function sync() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = last = null;
    drag = null;
    tx = ty = 0;
    if (canPaint()) {
      size();
      if (!reduced) wake();
    }
  }
  if (!photo.complete || !photo.naturalWidth)
    photo
      .decode()
      .then(() => {
        if (!stopped) sync();
      })
      .catch(() => {});
  function onMotionChange() {
    reduced = motion.matches;
    dx = dy = mx = my = yaw = pitch = current = 0;
    sync();
  }
  function step(now) {
    frame = null;
    if (!canPaint()) return;
    // With reduced motion, each input gets one direct draw and no spring-back.
    if (reduced) {
      yaw = dx;
      pitch = dy;
      paint(0);
      return;
    }
    const elapsed = last === null ? 0 : Math.min(100, now - last);
    const fps =
      drag || (lastInput > 0 && now - lastInput < 850) ? 60 : now - (lastInput || started) < 8000 ? 30 : 15;
    if (last === null || elapsed >= 1000 / fps - 1) {
      last = now;
      const steps = elapsed * 0.03;
      mx += (tx - mx) * (1 - 0.924 ** steps);
      my += (ty - my) * (1 - 0.924 ** steps);
      yaw += (dx - yaw) * (1 - 0.82 ** steps);
      pitch += (dy - pitch) * (1 - 0.82 ** steps);
      if (!drag) {
        dx *= 0.925 ** steps;
        dy *= 0.925 ** steps;
      }
      current += elapsed / 1000;
      paint(current);
    }
    wake();
  }
  display.onpointermove = (e) => {
    if (!e.isPrimary || !width || !height) return;
    if (!reduced) {
      const r = display.getBoundingClientRect();
      tx = cap((e.clientX - r.left) / width - 0.5, -0.5, 0.5);
      ty = cap((e.clientY - r.top) / height - 0.5, -0.5, 0.5);
    }
    if (drag?.id === e.pointerId) {
      lastInput = performance.now();
      dx = drag.dx + (e.clientX - drag.x) * 0.013;
      dy = drag.dy + (e.clientY - drag.y) * 0.009;
      wake();
    }
  };
  display.onpointerleave = () => {
    tx = ty = 0;
  };
  display.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    display.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx, dy };
    lastInput = performance.now();
  };
  display.onpointerup =
    display.onpointercancel =
    display.onlostpointercapture =
      (e) => {
        if (drag?.id !== e.pointerId) return;
        drag = null;
        tx = ty = 0;
      };
  display.onkeydown = (e) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      lastInput = performance.now();
      const amount = reduced ? 0.4 : 1;
      dx += e.key === "ArrowRight" ? amount : e.key === "ArrowLeft" ? -amount : 0;
      dy += e.key === "ArrowDown" ? amount * 0.8 : e.key === "ArrowUp" ? -amount * 0.8 : 0;
      wake();
    }
  };
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", onMotionChange);
  sync();
  return {
    suspend() {
      suspended = true;
      sync();
    },
    dismiss() {
      suspended = false;
      sync();
    },
    destroy() {
      stopped = true;
      sync();
      observer.disconnect();
      inView.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", onMotionChange);
      solid.removeEventListener("webglcontextlost", fallback);
      solid.removeEventListener("webglcontextrestored", restore);
      renderer?.dispose();
    },
  };
}
