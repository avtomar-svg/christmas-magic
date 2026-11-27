(() => {
  "use strict";

  const GREETING_TITLE = "Merry Christmas! 🎄✨";
  const GREETING_LINES = [
    "May your days be filled with happiness, your heart with warmth, and your life with countless beautiful moments.",
    "Wishing you love, laughter, success and a magical year ahead!",
  ];
  const QUOTE = "The magic of Christmas is not in the presents, but in the presence of love, kindness and the people who make life beautiful.";

  const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // original file from phone/computer
  const MAX_EDGE = 1280;                     // resized before upload (also strips location metadata)
  const MIN_EDGE = 256;
  const REQUEST_TIMEOUT_MS = 150_000;

  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SVGNS = "http://www.w3.org/2000/svg";

  // ---------------------------------------------------------------- garland
  function buildGarland() {
    const wire = $("wire");
    const bulbs = $("bulbs");
    const orns = $("ornaments");
    const len = wire.getTotalLength();
    const colors = ["#FFE7A8", "#FF5A5F", "#7FE0A8", "#FFFFFF", "#FFC85A"];
    let i = 0;
    for (let d = 20; d < len; d += 40, i++) {
      const p = wire.getPointAtLength(d);
      const q = wire.getPointAtLength(Math.min(len, d + 1));
      const angle = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI + 90;
      const g = document.createElementNS(SVGNS, "g");
      g.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${angle.toFixed(1)})`);
      g.innerHTML =
        `<rect x="-3" y="-1" width="6" height="7" rx="1" fill="#3B4A3E"/>` +
        `<ellipse class="bulb" cx="0" cy="13" rx="5" ry="8" fill="${colors[i % colors.length]}" style="animation-delay:${(-Math.random() * 2.6).toFixed(2)}s"/>`;
      bulbs.appendChild(g);
    }

    const pointAtX = (x) => {
      let best = wire.getPointAtLength(0);
      for (let d = 0; d < len; d += 2) {
        const p = wire.getPointAtLength(d);
        if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
      }
      return best;
    };
    const spec = [
      [150, 60, 17, "ornRed"], [300, 112, 15, "ornGold"], [450, 40, 14, "ornGreen"],
      [600, 120, 22, "ornRed"], [750, 52, 15, "ornWhite"], [900, 100, 16, "ornGold"], [1050, 56, 15, "ornGreen"],
    ];
    spec.forEach(([x, L, r, fill]) => {
      const p = pointAtX(x);
      const outer = document.createElementNS(SVGNS, "g");
      outer.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      outer.setAttribute("class", "ornament-hit");
      const swing = document.createElementNS(SVGNS, "g");
      swing.innerHTML =
        `<line x1="0" y1="0" x2="0" y2="${L}" stroke="#E2C68C" stroke-width="1" opacity=".7"/>` +
        `<rect x="-5" y="${L}" width="10" height="7" rx="1.5" fill="#D9B46A"/>` +
        `<circle cx="0" cy="${L + 7 + r}" r="${r}" fill="url(#${fill})"/>` +
        `<path d="M${-r * 0.92} ${L + 7 + r} Q0 ${L + 7 + r * 1.35} ${r * 0.92} ${L + 7 + r}" stroke="#F3DFA8" stroke-width="1.4" fill="none" opacity=".8"/>` +
        `<ellipse cx="${-r * 0.35}" cy="${L + 7 + r * 0.6}" rx="${r * 0.28}" ry="${r * 0.18}" fill="#fff" opacity=".55" transform="rotate(-30 ${-r * 0.35} ${L + 7 + r * 0.6})"/>`;
      outer.appendChild(swing);
      outer.addEventListener("pointerdown", () => swingOrnament(swing));
      orns.appendChild(outer);
    });
  }

  function swingOrnament(el) {
    if (reduceMotion || el.dataset.swinging) return;
    el.dataset.swinging = "1";
    const start = performance.now();
    const tick = (t) => {
      const s = (t - start) / 1000;
      const a = 16 * Math.exp(-s * 1.6) * Math.sin(s * 7);
      el.setAttribute("transform", `rotate(${a.toFixed(2)})`);
      if (s < 3) requestAnimationFrame(tick);
      else { el.removeAttribute("transform"); delete el.dataset.swinging; }
    };
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- snow
  function startSnow() {
    const canvas = $("snow");
    const ctx = canvas.getContext("2d");
    let w, h, dpr, flakes = [], running = true;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = reduceMotion ? 0 : Math.min(150, Math.round((w * h) / 9000));
      flakes = Array.from({ length: count }, () => newFlake(true));
    };
    const newFlake = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10,
      r: 0.8 + Math.random() * 2.6,
      vy: 0.3 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      sway: 0.3 + Math.random() * 0.8,
      a: 0.35 + Math.random() * 0.55,
    });
    const frame = () => {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.vy * (0.6 + f.r / 3);
        f.phase += 0.012;
        f.x += Math.sin(f.phase) * f.sway * 0.4;
        if (f.y > h + 10) Object.assign(f, newFlake(false));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${f.a})`;
        ctx.fill();
      }
      requestAnimationFrame(frame);
    };
    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => {
      running = !document.hidden;
      if (running) requestAnimationFrame(frame);
    });
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- state
  const well = $("well");
  const fileInput = $("fileInput");
  const previewImg = $("previewImg");
  const resultImg = $("resultImg");
  const consent = $("consent");
  const transformBtn = $("transformBtn");
  const errorBox = $("error");
  const frameEl = $("frame");

  let preparedDataUrl = null;
  let cardBlob = null;
  let cardPromise = null;
  let messageTimer = null;

  function setState(state) {
    well.dataset.state = state;
    previewImg.hidden = !(state === "preview" || state === "working");
    resultImg.hidden = state !== "result";
    $("working").hidden = state !== "working";
    $("panelTips").hidden = state !== "empty";
    $("panelPreview").hidden = state !== "preview";
    $("panelResult").hidden = state !== "result";
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }
  function clearError() { errorBox.hidden = true; errorBox.textContent = ""; }

  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 3200);
  }

  // ---------------------------------------------------------------- upload
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("decode"));
      img.src = src;
    });
  }

  async function handleFile(file) {
    clearError();
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) {
      return showError("Please choose a photo file (JPG, PNG or WebP).");
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return showError("That photo is larger than 20 MB. Please choose a smaller one.");
    }

    const url = URL.createObjectURL(file);
    let img;
    try {
      img = await loadImage(url);
    } catch {
      URL.revokeObjectURL(url);
      return showError("Your browser can't open this photo format. Please choose a JPG or PNG, or take a screenshot of the photo and upload that.");
    }
    URL.revokeObjectURL(url);

    const { naturalWidth: iw, naturalHeight: ih } = img;
    if (Math.min(iw, ih) < MIN_EDGE) {
      return showError("This photo is too small. Please choose one that's at least 256 pixels wide.");
    }

    // Re-encode in the browser: smaller upload, correct orientation, and no hidden GPS/location data.
    const scale = Math.min(1, MAX_EDGE / Math.max(iw, ih));
    const c = document.createElement("canvas");
    c.width = Math.round(iw * scale);
    c.height = Math.round(ih * scale);
    const cx = c.getContext("2d");
    cx.fillStyle = "#fff";
    cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(img, 0, 0, c.width, c.height);
    let quality = 0.9;
    let dataUrl = c.toDataURL("image/jpeg", quality);
    while (dataUrl.length > 4_000_000 && quality > 0.5) {
      quality -= 0.1;
      dataUrl = c.toDataURL("image/jpeg", quality);
    }

    preparedDataUrl = dataUrl;
    previewImg.src = dataUrl;
    consent.checked = false;
    transformBtn.disabled = true;
    setState("preview");
  }

  const loadingMessages = [
    "Stitching the red velvet coat…",
    "Fluffing the white fur trim…",
    "Polishing the gold buttons…",
    "Hanging the fairy lights…",
    "Letting the snow fall…",
    "Adding a sprinkle of Christmas magic…",
  ];

  async function transform() {
    if (!preparedDataUrl || !consent.checked) return;
    clearError();
    setState("working");
    transformBtn.disabled = true;
    let m = 0;
    $("workingMsg").textContent = loadingMessages[0];
    messageTimer = setInterval(() => {
      m = (m + 1) % loadingMessages.length;
      $("workingMsg").textContent = loadingMessages[m];
    }, 4000);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch("/api/transform", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: preparedDataUrl, consent: true }),
        signal: controller.signal,
      });
      let data = {};
      try { data = await res.json(); } catch { /* non-JSON error page */ }
      if (!res.ok || !data.image) throw new Error(data.error || messageForStatus(res.status));

      await new Promise((resolve, reject) => {
        resultImg.onload = resolve;
        resultImg.onerror = () => reject(new Error("The portrait couldn't be displayed. Please try again."));
        resultImg.src = data.image;
      });
      preparedDataUrl = null; // the original photo isn't needed any more
      setState("result");
      frameEl.classList.remove("revealed");
      void frameEl.offsetWidth;
      frameEl.classList.add("revealed");
      frameEl.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      cardBlob = null;
      cardPromise = buildCard().then((b) => (cardBlob = b));
    } catch (err) {
      setState("preview");
      transformBtn.disabled = !consent.checked;
      if (err.name === "AbortError") showError("The transformation took too long. Please try again.");
      else if (err instanceof TypeError) showError("We couldn't reach the server. Check your internet connection and try again.");
      else showError(err.message);
    } finally {
      clearTimeout(timeout);
      clearInterval(messageTimer);
    }
  }

  function messageForStatus(status) {
    if (status === 413) return "That photo is too large. Please choose a smaller one.";
    if (status === 429) return "Lots of people are making portraits right now. Please try again shortly.";
    if (status === 504) return "The transformation took too long. Please try again.";
    return "Something went wrong while creating your portrait. Please try again.";
  }

  // ---------------------------------------------------------------- card
  function wrapLines(ctx, text, maxWidth) {
    const words = text.split(" ");
    const lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function star(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? r * 0.42 : r;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  async function buildCard() {
    try {
      await Promise.all([
        document.fonts.load('104px "Pinyon Script"'),
        document.fonts.load('600 36px "Cormorant Garamond"'),
        document.fonts.load('italic 500 36px "Cormorant Garamond"'),
      ]);
    } catch { /* fallback fonts are fine */ }

    const W = 1080;
    const SCRIPT = '"Pinyon Script", "Apple Chancery", cursive';
    const SERIF = '"Cormorant Garamond", Georgia, serif';

    // Measure text first so the card height fits the content.
    const m = document.createElement("canvas").getContext("2d");
    m.font = `600 36px ${SERIF}`;
    const bodyLines = GREETING_LINES.flatMap((l, i) => (i ? ["", ...wrapLines(m, l, 860)] : wrapLines(m, l, 860)));
    m.font = `italic 500 36px ${SERIF}`;
    const quoteLines = wrapLines(m, QUOTE, 820);

    const frame = { x: 110, y: 150, w: 860, h: 1110 };
    const titleY = frame.y + frame.h + 150;
    const bodyY = titleY + 88;
    const bodyLH = 48;
    const dividerY = bodyY + bodyLines.length * bodyLH + 34;
    const quoteY = dividerY + 76;
    const quoteLH = 48;
    const footerY = quoteY + quoteLines.length * quoteLH + 56;
    const H = footerY + 60;

    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const ctx = c.getContext("2d");

    // background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#123E2D"); bg.addColorStop(0.55, "#0B2A1F"); bg.addColorStop(1, "#2A0A0F");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, frame.y + frame.h / 2, 100, W / 2, frame.y + frame.h / 2, 800);
    glow.addColorStop(0, "rgba(226,198,140,0.22)"); glow.addColorStop(1, "rgba(226,198,140,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    // snow
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.15 + rand() * 0.45})`;
      ctx.beginPath(); ctx.arc(rand() * W, rand() * H, 1 + rand() * 3, 0, Math.PI * 2); ctx.fill();
    }

    // fairy lights across the top
    ctx.strokeStyle = "#2B3B2F"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-20, 18);
    for (let x = 0; x < W + 200; x += 270) ctx.quadraticCurveTo(x + 135, 110, x + 270, 30);
    ctx.stroke();
    const bulbColors = ["#FFE7A8", "#FF5A5F", "#7FE0A8", "#FFFFFF", "#FFC85A"];
    for (let i = 0, x = 20; x < W; x += 54, i++) {
      const seg = ((x + 20) % 270) / 270;
      const y = 24 + 4 * 44 * seg * (1 - seg) + 18;
      ctx.save();
      ctx.shadowColor = bulbColors[i % 5]; ctx.shadowBlur = 22;
      ctx.fillStyle = bulbColors[i % 5];
      ctx.beginPath(); ctx.ellipse(x, y, 7, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // gilded frame
    const gold = ctx.createLinearGradient(frame.x, frame.y, frame.x + frame.w, frame.y + frame.h);
    [["0", "#7A5A24"], [".22", "#F3DFA8"], [".45", "#B8934A"], [".62", "#F8EBC4"], [".82", "#9C7835"], ["1", "#E9D29A"]]
      .forEach(([o, col]) => gold.addColorStop(Number(o), col));
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 24;
    ctx.fillStyle = gold; ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,246,214,0.7)"; ctx.lineWidth = 2;
    ctx.strokeRect(frame.x + 6, frame.y + 6, frame.w - 12, frame.h - 12);
    const mat = { x: frame.x + 18, y: frame.y + 18, w: frame.w - 36, h: frame.h - 36 };
    ctx.fillStyle = "#6B0D14"; ctx.fillRect(mat.x, mat.y, mat.w, mat.h);
    const ph = { x: mat.x + 16, y: mat.y + 16, w: mat.w - 32, h: mat.h - 32 };

    // portrait, cropped to fill (biased toward the top where faces usually are)
    const iw = resultImg.naturalWidth, ih = resultImg.naturalHeight;
    const s = Math.max(ph.w / iw, ph.h / ih);
    const sw = ph.w / s, sh = ph.h / s;
    const sx = (iw - sw) / 2, sy = (ih - sh) * 0.3;
    ctx.drawImage(resultImg, sx, sy, sw, sh, ph.x, ph.y, ph.w, ph.h);
    ctx.strokeStyle = "rgba(226,198,140,0.6)"; ctx.lineWidth = 2;
    ctx.strokeRect(ph.x, ph.y, ph.w, ph.h);

    // holly on the corner
    ctx.save();
    ctx.translate(frame.x + 14, frame.y + 6);
    ctx.fillStyle = "#1E5C40";
    ctx.beginPath(); ctx.ellipse(-22, -6, 36, 15, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#174D35";
    ctx.beginPath(); ctx.ellipse(26, -14, 36, 15, 0.35, 0, Math.PI * 2); ctx.fill();
    [["#C0182A", -6, 4], ["#A3141F", 10, 2], ["#C0182A", 2, 18]].forEach(([col, x, y]) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.beginPath(); ctx.arc(x - 3, y - 4, 3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    // greeting
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    const tg = ctx.createLinearGradient(0, titleY - 90, 0, titleY + 10);
    tg.addColorStop(0, "#FFF4D6"); tg.addColorStop(0.5, "#E2C68C"); tg.addColorStop(1, "#B8934A");
    ctx.save();
    ctx.shadowColor = "rgba(226,198,140,0.45)"; ctx.shadowBlur = 24;
    // Script title and emoji are drawn separately so the emoji stay a polite size.
    const [titleText, emoji] = [GREETING_TITLE.replace(/\s*🎄✨$/, ""), " 🎄✨"];
    ctx.font = `104px ${SCRIPT}`;
    const tw = ctx.measureText(titleText).width;
    ctx.font = `60px ${SERIF}`;
    const ew = ctx.measureText(emoji).width;
    const startX = W / 2 - (tw + ew) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = tg; ctx.font = `104px ${SCRIPT}`;
    ctx.fillText(titleText, startX, titleY);
    ctx.restore();
    ctx.textAlign = "left"; ctx.font = `60px ${SERIF}`;
    ctx.fillText(emoji, startX + tw, titleY - 8);
    ctx.textAlign = "center";

    ctx.fillStyle = "#FBF6EC"; ctx.font = `600 36px ${SERIF}`;
    bodyLines.forEach((line, i) => line && ctx.fillText(line, W / 2, bodyY + i * bodyLH));

    // divider
    ctx.strokeStyle = "rgba(226,198,140,0.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2 - 170, dividerY); ctx.lineTo(W / 2 - 30, dividerY);
    ctx.moveTo(W / 2 + 30, dividerY); ctx.lineTo(W / 2 + 170, dividerY); ctx.stroke();
    ctx.fillStyle = "#E2C68C"; star(ctx, W / 2, dividerY, 15);

    // quote
    ctx.fillStyle = "#F3E3B8"; ctx.font = `italic 500 36px ${SERIF}`;
    quoteLines.forEach((line, i) => {
      const t = (i === 0 ? "\u201C" : "") + line + (i === quoteLines.length - 1 ? "\u201D" : "");
      ctx.fillText(t, W / 2, quoteY + i * quoteLH);
    });

    ctx.fillStyle = "rgba(251,246,236,0.55)"; ctx.font = `600 24px ${SERIF}`;
    ctx.fillText(`Make your own Christmas portrait at ${location.host}`, W / 2, footerY);

    return new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.92));
  }

  async function getCardFile() {
    if (!cardBlob && cardPromise) await cardPromise;
    if (!cardBlob) cardBlob = await buildCard();
    return new File([cardBlob], "merry-christmas-portrait.jpg", { type: "image/jpeg" });
  }

  async function download() {
    try {
      const file = await getCardFile();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url; a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast("Your Christmas portrait is downloading 🎁");
    } catch {
      showError("The download couldn't start. Please try again.");
    }
  }

  const siteUrl = `${location.origin}/`;
  const shareText = `Merry Christmas! 🎄✨ Wishing you love, laughter, success and a magical year ahead! Make your own Christmas portrait here:`;

  async function share() {
    try {
      const file = await getCardFile();
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Merry Christmas!", text: `${shareText} ${siteUrl}` });
        return;
      }
      if (navigator.share) {
        await download();
        await navigator.share({ title: "Merry Christmas!", text: shareText, url: siteUrl });
        return;
      }
      await download();
      $("shareRow").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
      toast("Portrait downloaded. Attach it to your message 🎄");
    } catch (err) {
      if (err?.name !== "AbortError") showError("Sharing didn't work on this device. Download your portrait and share it from your gallery.");
    }
  }

  function setupShareLinks() {
    const enc = encodeURIComponent;
    $("waLink").href = `https://wa.me/?text=${enc(`${shareText} ${siteUrl}`)}`;
    $("fbLink").href = `https://www.facebook.com/sharer/sharer.php?u=${enc(siteUrl)}`;
    $("xLink").href = `https://twitter.com/intent/tweet?text=${enc(shareText)}&url=${enc(siteUrl)}`;
    $("tgLink").href = `https://t.me/share/url?url=${enc(siteUrl)}&text=${enc(shareText)}`;
    $("copyLink").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(siteUrl); toast("Link copied ✨"); }
      catch { prompt("Copy this link:", siteUrl); }
    });
    const probe = new File([new Blob(["x"], { type: "image/jpeg" })], "x.jpg", { type: "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [probe] })) {
      $("shareHint").textContent = "The share button sends your portrait to WhatsApp, Instagram and more. These links share the website.";
    }
  }

  function reset() {
    preparedDataUrl = null; cardBlob = null; cardPromise = null;
    previewImg.removeAttribute("src"); resultImg.removeAttribute("src");
    fileInput.value = "";
    clearError();
    setState("empty");
  }

  // ---------------------------------------------------------------- wire up
  function openPicker() { fileInput.value = ""; fileInput.click(); }

  $("heroUpload").addEventListener("click", () => {
    $("studio").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    if (well.dataset.state === "empty") openPicker();
  });
  fileInput.addEventListener("change", () => handleFile(fileInput.files[0]));
  $("changeBtn").addEventListener("click", openPicker);
  consent.addEventListener("change", () => (transformBtn.disabled = !consent.checked));
  transformBtn.addEventListener("click", transform);
  $("downloadBtn").addEventListener("click", download);
  $("shareBtn").addEventListener("click", share);
  $("againBtn").addEventListener("click", () => { reset(); $("studio").scrollIntoView({ behavior: "smooth" }); });

  ["dragenter", "dragover"].forEach((ev) => well.addEventListener(ev, (e) => {
    if (well.dataset.state !== "empty" && well.dataset.state !== "preview") return;
    e.preventDefault(); well.classList.add("dragging");
  }));
  ["dragleave", "drop"].forEach((ev) => well.addEventListener(ev, () => well.classList.remove("dragging")));
  well.addEventListener("drop", (e) => {
    if (well.dataset.state !== "empty" && well.dataset.state !== "preview") return;
    e.preventDefault();
    handleFile(e.dataTransfer.files[0]);
  });

  buildGarland();
  startSnow();
  setupShareLinks();
  setState("empty");
})();
