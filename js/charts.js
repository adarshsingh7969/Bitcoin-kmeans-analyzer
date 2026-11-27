/**
 * charts.js
 * Zero-dependency HiDPI Canvas renderers for temporal distribution,
 * feature histograms (raw vs log1p), K-sweep validation, interactive 2D PCA scatter,
 * cluster profile heatmap, post-hoc enrichment bars, and directed payment-flow ego subgraph.
 */
window.BTCAnalyzer = window.BTCAnalyzer || {};

window.BTCAnalyzer.Charts = (function () {
  const CLUSTER_COLORS = [
    "#3b82f6", // blue
    "#f59e0b", // amber
    "#06b6d4", // cyan
    "#8b5cf6", // purple
    "#ec4899", // pink
    "#10b981", // emerald
    "#f97316", // orange
    "#84cc16", // lime
    "#14b8a6", // teal
    "#eab308", // yellow
  ];

  function getClusterColor(c) {
    return CLUSTER_COLORS[c % CLUSTER_COLORS.length];
  }

  function setupCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(320, Math.floor(rect.width || canvas.parentElement.clientWidth || 640));
    const height = parseInt(canvas.getAttribute("height") || "260", 10);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  /**
   * 1. Temporal Distribution Bar Chart (Steps 1..49 + Fit/Holdout cutoff).
   */
  function drawTemporalOverview(canvas, nodes, splitStep) {
    const { ctx, width, height } = setupCanvas(canvas);
    const pad = { top: 24, right: 20, bottom: 32, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const counts = new Array(49).fill(0);
    for (const n of nodes) {
      const idx = Math.max(0, Math.min(48, n.timeStep - 1));
      counts[idx]++;
    }
    const maxCount = Math.max(1, ...counts);

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillStyle = "#6c7b96";
    for (let g = 0; g <= 4; g++) {
      const y = pad.top + (plotH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      const val = Math.round(maxCount * (1 - g / 4));
      ctx.textAlign = "right";
      ctx.fillText(String(val), pad.left - 6, y + 4);
    }

    const barW = Math.max(2, plotW / 49 - 2);
    for (let i = 0; i < 49; i++) {
      const step = i + 1;
      const x = pad.left + (i * plotW) / 49 + 1;
      const h = (counts[i] / maxCount) * plotH;
      const y = pad.top + plotH - h;
      ctx.fillStyle = step <= splitStep ? "#3b82f6" : "#f59e0b";
      ctx.fillRect(x, y, barW, h);

      if (step === 1 || step % 5 === 0 || step === 49) {
        ctx.fillStyle = "#9aa8c2";
        ctx.textAlign = "center";
        ctx.fillText(String(step), x + barW / 2, height - 10);
      }
    }

    if (splitStep < 49) {
      const cutX = pad.left + (splitStep * plotW) / 49;
      ctx.strokeStyle = "#f59e0b";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cutX, pad.top);
      ctx.lineTo(cutX, pad.top + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#fcd34d";
      ctx.textAlign = "left";
      ctx.fillText(`Holdout (t > ${splitStep})`, Math.min(width - 130, cutX + 6), pad.top + 12);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#3b82f6";
    ctx.fillRect(pad.left, 6, 10, 10);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`Development Fit (t = 1..${splitStep})`, pad.left + 14, 15);
  }

  /**
   * 1b. Side-by-side Feature Distribution Histogram (Raw vs Preprocessed).
   */
  function drawFeatureHistogram(canvas, rawVals, procVals, featureLabel) {
    const { ctx, width, height } = setupCanvas(canvas);
    if (!rawVals.length) return;

    function buildBins(arr, numBins = 16) {
      let minV = Infinity, maxV = -Infinity;
      for (const v of arr) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      if (maxV - minV < 1e-9) maxV = minV + 1;
      const bins = new Array(numBins).fill(0);
      for (const v of arr) {
        const idx = Math.min(numBins - 1, Math.floor(((v - minV) / (maxV - minV)) * numBins));
        bins[Math.max(0, idx)]++;
      }
      return { bins, minV, maxV };
    }

    const halfW = (width - 36) / 2;
    const panels = [
      { title: `Raw: ${featureLabel}`, data: buildBins(rawVals), color: "#f59e0b", x0: 14 },
      { title: `Preprocessed (log1p + z-score)`, data: buildBins(procVals), color: "#3b82f6", x0: halfW + 24 },
    ];

    const padTop = 28;
    const padBot = 28;
    const plotH = height - padTop - padBot;

    panels.forEach((p) => {
      const maxBin = Math.max(1, ...p.data.bins);
      const bw = Math.max(3, halfW / p.data.bins.length - 2);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "11px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(p.title, p.x0, 16);

      ctx.strokeStyle = "#1e293b";
      ctx.beginPath();
      ctx.moveTo(p.x0, padTop + plotH);
      ctx.lineTo(p.x0 + halfW, padTop + plotH);
      ctx.stroke();

      p.data.bins.forEach((cnt, i) => {
        const h = (cnt / maxBin) * plotH;
        const x = p.x0 + i * (halfW / p.data.bins.length) + 1;
        const y = padTop + plotH - h;
        ctx.fillStyle = p.color;
        ctx.fillRect(x, y, bw, h);
      });

      ctx.fillStyle = "#6c7b96";
      ctx.font = "10px JetBrains Mono, monospace";
      ctx.textAlign = "left";
      ctx.fillText(p.data.minV.toFixed(2), p.x0, height - 8);
      ctx.textAlign = "right";
      ctx.fillText(p.data.maxV.toFixed(2), p.x0 + halfW - 4, height - 8);
    });
  }

  /**
   * 2. Elbow (Inertia) + Silhouette Dual-Axis Validation Sweep Chart (K=2..10).
   */
  function drawValidationSweep(canvas, sweepResults, selectedK, recommendedK) {
    const { ctx, width, height } = setupCanvas(canvas);
    if (!sweepResults.length) return;

    const pad = { top: 28, right: 52, bottom: 34, left: 58 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const minIn = Math.min(...sweepResults.map((r) => r.inertia));
    const maxIn = Math.max(...sweepResults.map((r) => r.inertia), minIn + 1);
    const minSil = Math.min(0, ...sweepResults.map((r) => r.silhouette));
    const maxSil = Math.max(0.6, ...sweepResults.map((r) => r.silhouette));

    const xForIdx = (i) => pad.left + (i / Math.max(1, sweepResults.length - 1)) * plotW;
    const yInertia = (v) => pad.top + plotH - ((v - minIn) / (maxIn - minIn || 1)) * plotH;
    const ySil = (v) => pad.top + plotH - ((v - minSil) / (maxSil - minSil || 1)) * plotH;

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.font = "11px JetBrains Mono, monospace";
    for (let g = 0; g <= 4; g++) {
      const y = pad.top + (plotH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();

      const inVal = Math.round(maxIn - ((maxIn - minIn) * g) / 4);
      ctx.fillStyle = "#93c5fd";
      ctx.textAlign = "right";
      ctx.fillText(inVal > 999 ? `${(inVal / 1000).toFixed(1)}k` : String(inVal), pad.left - 6, y + 4);

      const silVal = maxSil - ((maxSil - minSil) * g) / 4;
      ctx.fillStyle = "#6ee7b7";
      ctx.textAlign = "left";
      ctx.fillText(silVal.toFixed(2), width - pad.right + 6, y + 4);
    }

    const selIdx = sweepResults.findIndex((r) => r.k === selectedK);
    if (selIdx >= 0) {
      const sx = xForIdx(selIdx);
      ctx.fillStyle = "rgba(245, 158, 11, 0.12)";
      ctx.fillRect(sx - 12, pad.top, 24, plotH);
    }

    ctx.strokeStyle = "#3b82f6";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    sweepResults.forEach((r, i) => {
      const x = xForIdx(i);
      const y = yInertia(r.inertia);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    sweepResults.forEach((r, i) => {
      const x = xForIdx(i);
      const y = ySil(r.silhouette);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    sweepResults.forEach((r, i) => {
      const x = xForIdx(i);
      const yi = yInertia(r.inertia);
      const ys = ySil(r.silhouette);

      ctx.fillStyle = r.k === selectedK ? "#f59e0b" : "#3b82f6";
      ctx.beginPath();
      ctx.arc(x, yi, r.k === selectedK ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = r.k === recommendedK ? "#fcd34d" : "#10b981";
      ctx.beginPath();
      ctx.arc(x, ys, r.k === recommendedK ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = r.k === selectedK ? "#fcd34d" : "#9aa8c2";
      ctx.textAlign = "center";
      ctx.fillText(`K=${r.k}`, x, height - 10);
    });

    ctx.textAlign = "left";
    ctx.fillStyle = "#3b82f6";
    ctx.fillRect(pad.left, 8, 10, 10);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("Inertia (WCSS)", pad.left + 14, 17);

    ctx.fillStyle = "#10b981";
    ctx.fillRect(pad.left + 125, 8, 10, 10);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`Silhouette (Best K=${recommendedK})`, pad.left + 139, 17);
  }

  /**
   * 3. Interactive 2D PCA Cluster Scatter Plot (zoom/pan/hover/click).
   */
  function createPCAScatterController(canvas, tooltipEl, onSelectNode) {
    let state = {
      points: [],
      centroids2D: [],
      zoom: 1,
      panX: 0,
      panY: 0,
      dragging: false,
      lastX: 0,
      lastY: 0,
      selectedTxId: null,
      bounds: { minX: -3, maxX: 3, minY: -3, maxY: 3 },
      screenPts: [],
    };

    function computeBounds(pts) {
      if (!pts.length) return { minX: -3, maxX: 3, minY: -3, maxY: 3 };
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const dx = (maxX - minX) * 0.12 || 1;
      const dy = (maxY - minY) * 0.12 || 1;
      return { minX: minX - dx, maxX: maxX + dx, minY: minY - dy, maxY: maxY + dy };
    }

    function draw() {
      const { ctx, width, height } = setupCanvas(canvas);
      const pad = { top: 18, right: 18, bottom: 28, left: 42 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;

      const { minX, maxX, minY, maxY } = state.bounds;
      const toScreenX = (x) =>
        pad.left + ((x - minX) / (maxX - minX || 1)) * plotW * state.zoom + state.panX;
      const toScreenY = (y) =>
        pad.top + (1 - (y - minY) / (maxY - minY || 1)) * plotH * state.zoom + state.panY;

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1;
      const ox = toScreenX(0);
      const oy = toScreenY(0);
      ctx.beginPath();
      ctx.moveTo(pad.left, oy);
      ctx.lineTo(width - pad.right, oy);
      ctx.moveTo(ox, pad.top);
      ctx.lineTo(ox, pad.top + plotH);
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.rect(pad.left, pad.top, plotW, plotH);
      ctx.clip();

      state.screenPts = [];
      for (const p of state.points) {
        const sx = toScreenX(p.x);
        const sy = toScreenY(p.y);
        state.screenPts.push({ ...p, sx, sy });

        const isSel = p.txId === state.selectedTxId;
        ctx.fillStyle = getClusterColor(p.cluster);
        ctx.globalAlpha = isSel ? 1 : 0.72;
        ctx.beginPath();
        ctx.arc(sx, sy, isSel ? 6 : 3.1, 0, Math.PI * 2);
        ctx.fill();

        if (isSel) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      state.centroids2D.forEach((c) => {
        const cx = toScreenX(c.x);
        const cy = toScreenY(c.y);
        ctx.fillStyle = "#0b0f17";
        ctx.strokeStyle = getClusterColor(c.cluster);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 10px JetBrains Mono, monospace";
        ctx.textAlign = "center";
        ctx.fillText(`C${c.cluster}`, cx, cy + 3.5);
      });

      ctx.restore();

      ctx.fillStyle = "#6c7b96";
      ctx.font = "11px JetBrains Mono, monospace";
      ctx.textAlign = "center";
      ctx.fillText("PC1 (Visualization Projection Only)", pad.left + plotW / 2, height - 8);
    }

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      state.zoom = Math.max(0.5, Math.min(8, state.zoom * factor));
      draw();
    });

    canvas.addEventListener("mousedown", (e) => {
      state.dragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
    });

    window.addEventListener("mouseup", () => {
      state.dragging = false;
    });

    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (state.dragging) {
        state.panX += e.clientX - state.lastX;
        state.panY += e.clientY - state.lastY;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        tooltipEl.classList.add("hidden");
        draw();
        return;
      }

      let nearest = null;
      let minDist = 11;
      for (const sp of state.screenPts) {
        const d = Math.hypot(sp.sx - mx, sp.sy - my);
        if (d < minDist) {
          minDist = d;
          nearest = sp;
        }
      }

      if (nearest) {
        tooltipEl.classList.remove("hidden");
        tooltipEl.style.left = `${Math.min(rect.width - 210, mx + 12)}px`;
        tooltipEl.style.top = `${Math.max(8, my - 12)}px`;
        tooltipEl.innerHTML = `
          <strong>${nearest.txId}</strong> (t=${nearest.timeStep}, ${nearest.isFit ? "Fit" : "Holdout"})<br/>
          Cluster: <strong>C${nearest.cluster}</strong><br/>
          In/Out Deg: ${nearest.inDeg} / ${nearest.outDeg}<br/>
          Value Proxy: ${nearest.valProxy.toFixed(2)}<br/>
          <em>Click to inspect subgraph</em>
        `;
      } else {
        tooltipEl.classList.add("hidden");
      }
    });

    canvas.addEventListener("mouseleave", () => {
      tooltipEl.classList.add("hidden");
    });

    canvas.addEventListener("click", (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let nearest = null;
      let minDist = 12;
      for (const sp of state.screenPts) {
        const d = Math.hypot(sp.sx - mx, sp.sy - my);
        if (d < minDist) {
          minDist = d;
          nearest = sp;
        }
      }
      if (nearest) {
        state.selectedTxId = nearest.txId;
        draw();
        if (onSelectNode) onSelectNode(nearest.txId);
      }
    });

    return {
      update(points, centroids2D, selectedTxId) {
        state.points = points;
        state.centroids2D = centroids2D;
        if (selectedTxId) state.selectedTxId = selectedTxId;
        state.bounds = computeBounds(points);
        draw();
      },
      resetView() {
        state.zoom = 1;
        state.panX = 0;
        state.panY = 0;
        draw();
      },
      redraw: draw,
    };
  }

  /**
   * 4. Cluster Feature Profile Heatmap (Standardized Centroid Means).
   */
  function drawClusterProfiles(canvas, centroids, featureDefs) {
    const { ctx, width, height } = setupCanvas(canvas);
    if (!centroids.length || !featureDefs.length) return;

    const k = centroids.length;
    const d = featureDefs.length;
    const pad = { top: 34, right: 18, bottom: 72, left: 68 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const cellW = plotW / d;
    const cellH = plotH / k;

    for (let c = 0; c < k; c++) {
      ctx.fillStyle = getClusterColor(c);
      ctx.font = "bold 12px JetBrains Mono, monospace";
      ctx.textAlign = "right";
      ctx.fillText(`Cluster ${c}`, pad.left - 10, pad.top + c * cellH + cellH / 2 + 4);

      for (let j = 0; j < d; j++) {
        const z = centroids[c][j];
        const clamped = Math.max(-2.5, Math.min(2.5, z));
        const norm = clamped / 2.5;
        let fill;
        if (norm >= 0) {
          const alpha = 0.12 + 0.72 * norm;
          fill = `rgba(245, 158, 11, ${alpha.toFixed(2)})`;
        } else {
          const alpha = 0.12 + 0.72 * Math.abs(norm);
          fill = `rgba(59, 130, 246, ${alpha.toFixed(2)})`;
        }

        const x = pad.left + j * cellW;
        const y = pad.top + c * cellH;
        ctx.fillStyle = fill;
        ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);

        ctx.fillStyle = "#f8fafc";
        ctx.font = "10.5px JetBrains Mono, monospace";
        ctx.textAlign = "center";
        ctx.fillText(z.toFixed(2), x + cellW / 2, y + cellH / 2 + 4);
      }
    }

    featureDefs.forEach((def, j) => {
      const x = pad.left + j * cellW + cellW / 2;
      const y = pad.top + plotH + 10;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "10.5px Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(def.label, 0, 0);
      ctx.restore();
    });

    ctx.textAlign = "left";
    ctx.font = "11px Inter, sans-serif";
    ctx.fillStyle = "#93c5fd";
    ctx.fillText("Blue = Below Avg (z < 0)", pad.left, 16);
    ctx.fillStyle = "#fcd34d";
    ctx.fillText("Amber = Above Avg (z > 0)", pad.left + 165, 16);
  }

  /**
   * 5. Post-Hoc Illicit Enrichment Chart (Cluster Illicit % vs Baseline, Fit vs Holdout).
   */
  function drawEnrichmentChart(canvas, clusterStats, baselinePct) {
    const { ctx, width, height } = setupCanvas(canvas);
    if (!clusterStats.length) return;

    const pad = { top: 28, right: 20, bottom: 36, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxPct = Math.max(
      25,
      baselinePct * 1.4,
      ...clusterStats.map((s) => Math.max(s.fitIllicitPct, s.holdoutIllicitPct, s.illicitPct))
    );

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.font = "11px JetBrains Mono, monospace";
    for (let g = 0; g <= 4; g++) {
      const y = pad.top + (plotH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      const val = ((maxPct * (4 - g)) / 4).toFixed(0);
      ctx.fillStyle = "#6c7b96";
      ctx.textAlign = "right";
      ctx.fillText(`${val}%`, pad.left - 6, y + 4);
    }

    const groupW = plotW / clusterStats.length;
    const barW = Math.min(28, Math.max(10, groupW * 0.28));

    clusterStats.forEach((s, i) => {
      const cx = pad.left + i * groupW + groupW / 2;

      const hFit = (s.fitIllicitPct / maxPct) * plotH;
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(cx - barW - 2, pad.top + plotH - hFit, barW, hFit);

      const hHold = (s.holdoutIllicitPct / maxPct) * plotH;
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(cx + 2, pad.top + plotH - hHold, barW, hHold);

      ctx.fillStyle = "#cbd5e1";
      ctx.textAlign = "center";
      ctx.fillText(`C${s.cluster}`, cx, height - 12);
    });

    const baseY = pad.top + plotH - (baselinePct / maxPct) * plotH;
    ctx.strokeStyle = "#10b981";
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pad.left, baseY);
    ctx.lineTo(width - pad.right, baseY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = "left";
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(pad.left, 8, 10, 10);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("Fit Illicit %", pad.left + 14, 17);

    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(pad.left + 100, 8, 10, 10);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("Holdout Illicit %", pad.left + 114, 17);

    ctx.fillStyle = "#6ee7b7";
    ctx.fillText(`— Baseline (${baselinePct.toFixed(1)}%)`, pad.left + 235, 17);
  }

  /**
   * 6. Directed Payment-Flow 1-Hop Ego Subgraph Canvas.
   */
  function drawEgoGraph(canvas, centerNode, allNodes, assignments) {
    const { ctx, width, height } = setupCanvas(canvas);
    if (!centerNode) {
      ctx.fillStyle = "#6c7b96";
      ctx.font = "13px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Select a transaction to visualize its 1-hop payment flow.", width / 2, height / 2);
      return;
    }

    const labelColor = (lbl) =>
      lbl === "illicit" ? "#ef4444" : lbl === "licit" ? "#10b981" : "#64748b";

    const inList = centerNode.inNeighbors.slice(0, 8).map((idx) => ({ node: allNodes[idx], idx }));
    const outList = centerNode.outNeighbors.slice(0, 8).map((idx) => ({ node: allNodes[idx], idx }));

    const cx = width / 2;
    const cy = height / 2;

    function drawArrow(x1, y1, x2, y2, color) {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const rEnd = 18;
      const ex = x2 - Math.cos(angle) * rEnd;
      const ey = y2 - Math.sin(angle) * rEnd;
      const sx = x1 + Math.cos(angle) * 16;
      const sy = y1 + Math.sin(angle) * 16;

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      const head = 7;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - head * Math.cos(angle - Math.PI / 6), ey - head * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(ex - head * Math.cos(angle + Math.PI / 6), ey - head * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }

    function drawNodeCircle(x, y, radius, fillColor, ringColor, title, sub) {
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      if (ringColor) {
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 10px JetBrains Mono, monospace";
      ctx.textAlign = "center";
      ctx.fillText(title, x, y + 3.5);
      if (sub) {
        ctx.fillStyle = "#9aa8c2";
        ctx.font = "10px JetBrains Mono, monospace";
        ctx.fillText(sub, x, y + radius + 12);
      }
    }

    inList.forEach((item, i) => {
      const y = ((i + 1) / (inList.length + 1)) * height;
      const x = Math.max(58, width * 0.16);
      drawArrow(x, y, cx, cy, "#475569");
      const cl = assignments[item.idx];
      drawNodeCircle(x, y, 13, labelColor(item.node.label), getClusterColor(cl), `C${cl}`, item.node.txId.slice(0, 10));
    });

    outList.forEach((item, i) => {
      const y = ((i + 1) / (outList.length + 1)) * height;
      const x = Math.min(width - 58, width * 0.84);
      drawArrow(cx, cy, x, y, "#64748b");
      const cl = assignments[item.idx];
      drawNodeCircle(x, y, 13, labelColor(item.node.label), getClusterColor(cl), `C${cl}`, item.node.txId.slice(0, 10));
    });

    const centerCluster = assignments[centerNode._index];
    drawNodeCircle(
      cx,
      cy,
      20,
      labelColor(centerNode.label),
      "#f59e0b",
      `C${centerCluster}`,
      `${centerNode.txId} (t=${centerNode.timeStep})`
    );

    ctx.textAlign = "left";
    ctx.font = "10.5px Inter, sans-serif";
    ctx.fillStyle = "#ef4444";
    ctx.fillText("● Illicit", 10, 16);
    ctx.fillStyle = "#10b981";
    ctx.fillText("● Licit", 64, 16);
    ctx.fillStyle = "#64748b";
    ctx.fillText("● Unknown", 112, 16);
  }

  return {
    getClusterColor,
    drawTemporalOverview,
    drawFeatureHistogram,
    drawValidationSweep,
    createPCAScatterController,
    drawClusterProfiles,
    drawEnrichmentChart,
    drawEgoGraph,
  };
})();
