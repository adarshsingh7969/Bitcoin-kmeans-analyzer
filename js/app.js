/**
 * app.js
 * Orchestrates the assignment-ready 5-step Bitcoin Transaction k-Means Pipeline:
 * - Objective 1: Frequency, Value & Topology feature engineering + distribution explorer
 * - Objective 2: Unsupervised k-Means + Optimal K selection + Cluster summary cards + PCA map
 * - Objective 3: Post-hoc case-study validation, guided cases, enrichment & flow subgraph
 */
(function () {
  const { MathML, DatasetSim, Features, Charts } = window.BTCAnalyzer;

  const state = {
    sourceMode: "synthetic",
    rawDataset: null,
    aligned: null,
    engineered: null,
    splitStep: 34,
    fitIndices: [],
    holdoutIndices: [],
    featureMatrixResult: null,
    scaledMatrix: [],
    sweepResults: [],
    recommendedK: 5,
    selectedK: 5,
    userPinnedK: false,
    nInit: 5,
    model: null,
    pca: null,
    postHoc: null,
    selectedTxId: null,
    pcaController: null,
  };

  const els = {
    tabs: document.querySelectorAll(".step-tab"),
    panels: document.querySelectorAll(".step-panel"),
    objCards: document.querySelectorAll(".obj-card"),
    bannerObj1: document.getElementById("banner-obj1"),
    bannerObj2: document.getElementById("banner-obj2"),
    bannerObj3: document.getElementById("banner-obj3"),

    statusDatasetText: document.getElementById("status-dataset-text"),
    statusNodesCount: document.getElementById("status-nodes-count"),
    statusEdgesCount: document.getElementById("status-edges-count"),
    statusKVal: document.getElementById("status-k-val"),
    pillLabelGate: document.getElementById("pill-label-gate"),
    statusLabelGate: document.getElementById("status-label-gate"),

    presetTemporal: document.getElementById("preset-temporal"),
    presetFull: document.getElementById("preset-full"),
    presetFast: document.getElementById("preset-fast"),
    btnDownloadSampleCsvs: document.getElementById("btn-download-sample-csvs"),

    modeSynthetic: document.getElementById("mode-synthetic"),
    modeCsv: document.getElementById("mode-csv"),
    syntheticControls: document.getElementById("synthetic-controls"),
    csvControls: document.getElementById("csv-controls"),

    simNodeCount: document.getElementById("sim-node-count"),
    simNodeCountVal: document.getElementById("sim-node-count-val"),
    simSeed: document.getElementById("sim-seed"),
    btnRegenerateSim: document.getElementById("btn-regenerate-sim"),

    fileFeatures: document.getElementById("file-features"),
    fileClasses: document.getElementById("file-classes"),
    fileEdges: document.getElementById("file-edges"),
    fileFeaturesStatus: document.getElementById("file-features-status"),
    fileClassesStatus: document.getElementById("file-classes-status"),
    fileEdgesStatus: document.getElementById("file-edges-status"),
    csvMaxNodes: document.getElementById("csv-max-nodes"),
    btnLoadCsv: document.getElementById("btn-load-csv"),

    splitTimestep: document.getElementById("split-timestep"),
    splitTimestepVal: document.getElementById("split-timestep-val"),
    optLog1p: document.getElementById("opt-log1p"),
    optStandardize: document.getElementById("opt-standardize"),
    optDropZerovar: document.getElementById("opt-drop-zerovar"),
    optExcludeTime: document.getElementById("opt-exclude-time"),
    optCausalGraph: document.getElementById("opt-causal-graph"),

    statAlignedTx: document.getElementById("stat-aligned-tx"),
    statValidEdges: document.getElementById("stat-valid-edges"),
    statDropped: document.getElementById("stat-dropped"),
    statSplitRatio: document.getElementById("stat-split-ratio"),
    canvasTemporalOverview: document.getElementById("canvas-temporal-overview"),

    famFreq: document.getElementById("fam-freq"),
    famVal: document.getElementById("fam-val"),
    famTopo: document.getElementById("fam-topo"),
    listFreqFeatures: document.getElementById("list-freq-features"),
    listValFeatures: document.getElementById("list-val-features"),
    listTopoFeatures: document.getElementById("list-topo-features"),
    histFeatureSelect: document.getElementById("hist-feature-select"),
    canvasFeatureHist: document.getElementById("canvas-feature-hist"),
    tableSampleFeaturesBody: document.querySelector("#table-sample-features tbody"),
    activeFeatureCount: document.getElementById("active-feature-count"),
    tableFeatureStatsBody: document.querySelector("#table-feature-stats tbody"),

    sliderK: document.getElementById("slider-k"),
    inputK: document.getElementById("input-k"),
    inputNInit: document.getElementById("input-ninit"),
    btnUseOptimalK: document.getElementById("btn-use-optimal-k"),
    btnFitKmeans: document.getElementById("btn-fit-kmeans"),
    btnRunPipeline: document.getElementById("btn-run-pipeline"),
    btnRecomputeClustering: document.getElementById("btn-recompute-clustering"),

    kpiK: document.getElementById("kpi-k"),
    kpiKRec: document.getElementById("kpi-k-rec"),
    kpiInertia: document.getElementById("kpi-inertia"),
    kpiSilhouette: document.getElementById("kpi-silhouette"),
    kpiDbi: document.getElementById("kpi-dbi"),
    kpiPcaVar: document.getElementById("kpi-pca-var"),
    clusterCardsGrid: document.getElementById("cluster-cards-grid"),

    canvasValidationSweep: document.getElementById("canvas-validation-sweep"),
    tableKSweepBody: document.querySelector("#table-k-sweep tbody"),
    canvasPcaScatter: document.getElementById("canvas-pca-scatter"),
    pcaTooltip: document.getElementById("pca-tooltip"),
    pcaSubsetFilter: document.getElementById("pca-subset-filter"),
    btnResetPcaZoom: document.getElementById("btn-reset-pca-zoom"),
    pcaLegend: document.getElementById("pca-legend"),
    canvasClusterProfiles: document.getElementById("canvas-cluster-profiles"),
    tableClusterProfiles: document.getElementById("table-cluster-profiles"),

    posthocBaseline: document.getElementById("posthoc-baseline"),
    posthocAri: document.getElementById("posthoc-ari"),
    posthocNmi: document.getElementById("posthoc-nmi"),
    posthocPeakEnrich: document.getElementById("posthoc-peak-enrich"),
    posthocPeakCluster: document.getElementById("posthoc-peak-cluster"),
    posthocUnknownShare: document.getElementById("posthoc-unknown-share"),
    guidedCaseStudies: document.getElementById("guided-case-studies"),
    tableContingencyBody: document.querySelector("#table-contingency tbody"),
    canvasEnrichmentChart: document.getElementById("canvas-enrichment-chart"),

    caseSearchTx: document.getElementById("case-search-tx"),
    caseClassFilter: document.getElementById("case-class-filter"),
    caseClusterFilter: document.getElementById("case-cluster-filter"),
    tableCaseExplorerBody: document.querySelector("#table-case-explorer tbody"),
    selectedTxBadge: document.getElementById("selected-tx-badge"),
    canvasEgoGraph: document.getElementById("canvas-ego-graph"),
    txInspectorDetails: document.getElementById("tx-inspector-details"),

    liveReportSummary: document.getElementById("live-report-summary"),
    btnPrintReport: document.getElementById("btn-print-report"),
    btnExportJson: document.getElementById("btn-export-json"),
    btnExportCsv: document.getElementById("btn-export-csv"),
  };

  function switchStep(stepNum) {
    els.tabs.forEach((t) => t.classList.toggle("active", t.dataset.step === String(stepNum)));
    els.panels.forEach((p) => p.classList.toggle("active", p.id === `panel-${stepNum}`));

    if (Number(stepNum) >= 4) {
      els.pillLabelGate.classList.add("unlocked");
      els.statusLabelGate.textContent = "POST-HOC EVAL ONLY";
    } else {
      els.pillLabelGate.classList.remove("unlocked");
      els.statusLabelGate.textContent = "LABELS ISOLATED";
    }

    requestAnimationFrame(() => renderActiveStepCanvases(Number(stepNum)));
  }

  function renderActiveStepCanvases(stepNum) {
    if (!state.engineered) return;
    if (stepNum === 1) {
      Charts.drawTemporalOverview(els.canvasTemporalOverview, state.aligned.nodes, state.splitStep);
    } else if (stepNum === 2) {
      renderSelectedFeatureHistogram();
    } else if (stepNum === 3 && state.model) {
      Charts.drawValidationSweep(els.canvasValidationSweep, state.sweepResults, state.selectedK, state.recommendedK);
      renderPCAScatter();
      Charts.drawClusterProfiles(els.canvasClusterProfiles, state.model.centroids, state.featureMatrixResult.activeDefs);
    } else if (stepNum === 4 && state.postHoc) {
      Charts.drawEnrichmentChart(els.canvasEnrichmentChart, state.postHoc.clusterStats, state.postHoc.baselinePct);
      renderSelectedTxInspector();
    }
  }

  function describeClusterBehavior(centroid, activeDefs) {
    const scored = activeDefs.map((def, idx) => ({
      label: def.label,
      family: def.family,
      z: centroid[idx],
    }));
    scored.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    const top = scored.slice(0, 2);
    if (!top.length) return "Unprofiled";
    return top
      .map((t) => `${t.z >= 0 ? "High" : "Low"} ${t.label.replace(" Proxy", "")}`)
      .join(" / ");
  }

  function runDataAndFeatures() {
    if (!state.rawDataset) return;

    state.splitStep = Number(els.splitTimestep.value);
    state.aligned = Features.alignAndValidate(state.rawDataset.nodes, state.rawDataset.edges);
    state.engineered = Features.engineerFeatures(state.aligned.nodes, state.aligned.edges, {
      causalGraph: els.optCausalGraph.checked,
    });

    state.engineered.nodes.forEach((n, idx) => {
      n._index = idx;
    });

    state.fitIndices = [];
    state.holdoutIndices = [];
    state.engineered.nodes.forEach((n, idx) => {
      if (n.timeStep <= state.splitStep) state.fitIndices.push(idx);
      else state.holdoutIndices.push(idx);
    });

    if (!state.fitIndices.length) {
      state.fitIndices = state.engineered.nodes.map((_, i) => i);
    }

    els.statusDatasetText.textContent =
      state.rawDataset.sourceType === "csv" ? "Uploaded Elliptic CSV" : "Synthetic Elliptic-Schema";
    els.statusNodesCount.textContent = state.aligned.stats.alignedTx.toLocaleString();
    els.statusEdgesCount.textContent = state.aligned.stats.validEdges.toLocaleString();

    els.statAlignedTx.textContent = state.aligned.stats.alignedTx.toLocaleString();
    els.statValidEdges.textContent = state.aligned.stats.validEdges.toLocaleString();
    els.statDropped.textContent = `${state.aligned.stats.droppedNodes} / ${state.aligned.stats.droppedEdges}`;
    els.statSplitRatio.textContent = `${state.fitIndices.length} / ${state.holdoutIndices.length}`;

    Charts.drawTemporalOverview(els.canvasTemporalOverview, state.aligned.nodes, state.splitStep);

    const families = {
      frequency: els.famFreq.checked,
      value: els.famVal.checked,
      topology: els.famTopo.checked,
    };
    if (!families.frequency && !families.value && !families.topology) {
      families.frequency = true;
      els.famFreq.checked = true;
    }

    state.featureMatrixResult = Features.buildFeatureMatrix(state.engineered.nodes, state.fitIndices, {
      families,
      useLog1p: els.optLog1p.checked,
      dropZeroVar: els.optDropZerovar.checked,
      excludeTimeStep: els.optExcludeTime.checked,
    });

    const rawMatrix = state.featureMatrixResult.allMatrix;
    const fitRawMatrix = state.fitIndices.map((idx) => rawMatrix[idx]);

    if (els.optStandardize.checked) {
      const scaler = MathML.fitScaler(fitRawMatrix);
      state.scaledMatrix = MathML.transformScaler(rawMatrix, scaler);
    } else {
      state.scaledMatrix = rawMatrix;
    }

    renderFeatureEngineeringTab();
    runClusteringAndValidation(true);
  }

  function renderFeatureEngineeringTab() {
    const defs = Features.FEATURE_DEFINITIONS;
    const renderList = (ul, family) => {
      ul.innerHTML = "";
      defs
        .filter((d) => d.family === family)
        .forEach((d) => {
          const li = document.createElement("li");
          li.innerHTML = `<span><code>${d.key}</code> — ${d.desc}</span>`;
          ul.appendChild(li);
        });
    };
    renderList(els.listFreqFeatures, "frequency");
    renderList(els.listValFeatures, "value");
    renderList(els.listTopoFeatures, "topology");

    const { stats, activeDefs } = state.featureMatrixResult;
    els.activeFeatureCount.textContent = `${activeDefs.length} active features`;

    const famCounts = { frequency: 0, value: 0, topology: 0 };
    activeDefs.forEach((d) => {
      if (famCounts[d.family] !== undefined) famCounts[d.family]++;
    });
    els.bannerObj1.textContent = `${activeDefs.length} Active (${famCounts.frequency} Freq, ${famCounts.value} Val, ${famCounts.topology} Topo)`;

    // Populate histogram selector
    const prevHist = els.histFeatureSelect.value;
    els.histFeatureSelect.innerHTML = "";
    activeDefs.forEach((d, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = `${d.label} (${d.family})`;
      els.histFeatureSelect.appendChild(opt);
    });
    if (prevHist && Number(prevHist) < activeDefs.length) {
      els.histFeatureSelect.value = prevHist;
    }
    renderSelectedFeatureHistogram();

    // Sample transactions table
    els.tableSampleFeaturesBody.innerHTML = "";
    state.engineered.nodes.slice(0, 15).forEach((n) => {
      const f = n.features;
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><code>${n.txId}</code></td>
        <td>t=${n.timeStep}</td>
        <td>${f.in_degree} / ${f.out_degree}</td>
        <td>${f.input_count} / ${f.output_count}</td>
        <td>${f.total_value_proxy.toFixed(2)}</td>
        <td>${f.value_dispersion.toFixed(2)}</td>
        <td>${f.pagerank_proxy.toFixed(2)}</td>
      `;
      els.tableSampleFeaturesBody.appendChild(tr);
    });

    els.tableFeatureStatsBody.innerHTML = "";
    stats.forEach((s) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${s.label}</strong> <code>${s.key}</code></td>
        <td>${s.family}</td>
        <td>${s.rawMean.toFixed(3)}</td>
        <td>${s.rawStd.toFixed(3)}</td>
        <td>${s.rawMin.toFixed(3)}</td>
        <td>${s.rawMax.toFixed(3)}</td>
        <td>${s.logApplied ? "Yes" : "No"}</td>
        <td><span class="pill ${s.kept ? "pill-licit" : "pill-unknown"}">${s.kept ? "Active" : "Dropped (0-var)"}</span></td>
      `;
      els.tableFeatureStatsBody.appendChild(tr);
    });
  }

  function renderSelectedFeatureHistogram() {
    if (!state.featureMatrixResult || !state.scaledMatrix.length) return;
    const idx = Math.max(0, Number(els.histFeatureSelect.value) || 0);
    const def = state.featureMatrixResult.activeDefs[idx];
    if (!def) return;
    const rawVals = state.engineered.nodes.map((n) =>
      def.key === "time_step" ? n.timeStep : n.features[def.key]
    );
    const procVals = state.scaledMatrix.map((r) => r[idx]);
    Charts.drawFeatureHistogram(els.canvasFeatureHist, rawVals, procVals, def.label);
  }

  function runClusteringAndValidation(autoSweep = true) {
    if (!state.scaledMatrix.length) return;
    const seed = Number(els.simSeed.value) || 42;
    state.nInit = Math.max(1, Math.min(15, Number(els.inputNInit.value) || 5));

    const fitMatrix = state.fitIndices.map((idx) => state.scaledMatrix[idx]);
    state.pca = MathML.computePCA2D(fitMatrix, state.scaledMatrix);

    if (autoSweep) {
      state.sweepResults = [];
      let bestSil = -Infinity;
      let bestK = 4;

      for (let k = 2; k <= 10; k++) {
        const res = MathML.kmeans(fitMatrix, k, { nInit: Math.min(3, state.nInit), maxIter: 60, seed });
        const sil = MathML.silhouetteScore(fitMatrix, res.assignments, k, 450, seed);
        const dbi = MathML.daviesBouldinIndex(fitMatrix, res.assignments, res.centroids, k);
        state.sweepResults.push({ k, inertia: res.inertia, silhouette: sil, dbi });
        if (sil > bestSil) {
          bestSil = sil;
          bestK = k;
        }
      }
      state.recommendedK = bestK;
      if (!state.userPinnedK) {
        state.selectedK = bestK;
        els.inputK.value = bestK;
        els.sliderK.value = bestK;
      }
    }

    state.selectedK = Math.max(2, Math.min(10, Number(els.inputK.value) || state.recommendedK));
    els.inputK.value = state.selectedK;
    els.sliderK.value = state.selectedK;

    const kmFit = MathML.kmeans(fitMatrix, state.selectedK, { nInit: state.nInit, maxIter: 100, seed });
    const fullAssign = MathML.assignCentroids(state.scaledMatrix, kmFit.centroids);
    const silSelected = MathML.silhouetteScore(fitMatrix, kmFit.assignments, state.selectedK, 600, seed);
    const dbiSelected = MathML.daviesBouldinIndex(fitMatrix, kmFit.assignments, kmFit.centroids, state.selectedK);

    const centroids2D = kmFit.centroids.map((_, c) => {
      let sx = 0, sy = 0, cnt = 0;
      fullAssign.assignments.forEach((cl, idx) => {
        if (cl === c) {
          sx += state.pca.coords[idx][0];
          sy += state.pca.coords[idx][1];
          cnt++;
        }
      });
      return { cluster: c, x: cnt ? sx / cnt : 0, y: cnt ? sy / cnt : 0 };
    });

    state.model = {
      centroids: kmFit.centroids,
      centroids2D,
      assignments: fullAssign.assignments,
      fitInertia: kmFit.inertia,
      totalInertia: fullAssign.inertia,
      silhouette: silSelected,
      dbi: dbiSelected,
      clusterNames: kmFit.centroids.map((c) => describeClusterBehavior(c, state.featureMatrixResult.activeDefs)),
    };

    els.statusKVal.textContent = String(state.selectedK);
    els.bannerObj2.textContent = `K = ${state.selectedK} Clusters • Silhouette = ${silSelected.toFixed(3)} • DBI = ${dbiSelected.toFixed(2)}`;
    renderClusteringTab();
    runPostHocEvaluation();
    renderReportSummary();
  }

  function renderClusteringTab() {
    const m = state.model;
    els.kpiK.textContent = `K = ${state.selectedK}`;
    els.kpiKRec.textContent = `Silhouette best: K = ${state.recommendedK}`;
    els.kpiInertia.textContent = m.fitInertia.toFixed(1);
    els.kpiSilhouette.textContent = m.silhouette.toFixed(3);
    els.kpiDbi.textContent = m.dbi.toFixed(3);
    els.kpiPcaVar.textContent = `${(state.pca.totalExplained * 100).toFixed(1)}%`;

    const counts = new Array(state.selectedK).fill(0);
    m.assignments.forEach((c) => counts[c]++);

    // Cluster summary cards
    els.clusterCardsGrid.innerHTML = "";
    m.centroids.forEach((_, c) => {
      const color = Charts.getClusterColor(c);
      const share = ((counts[c] / m.assignments.length) * 100).toFixed(1);
      const card = document.createElement("div");
      card.className = "cluster-summary-card";
      card.style.borderTopColor = color;
      card.innerHTML = `
        <div class="cs-head">
          <strong style="color:${color}">Cluster C${c}</strong>
          <span>${counts[c].toLocaleString()} tx (${share}%)</span>
        </div>
        <div class="cs-title">${m.clusterNames[c]}</div>
        <div class="cs-meta">Centroid profile across ${state.featureMatrixResult.activeDefs.length} features</div>
      `;
      els.clusterCardsGrid.appendChild(card);
    });

    Charts.drawValidationSweep(els.canvasValidationSweep, state.sweepResults, state.selectedK, state.recommendedK);

    els.tableKSweepBody.innerHTML = "";
    state.sweepResults.forEach((r) => {
      const tr = document.createElement("tr");
      if (r.k === state.selectedK) tr.classList.add("selected-row");
      tr.innerHTML = `
        <td><strong>K=${r.k}</strong> ${r.k === state.recommendedK ? '<span class="pill pill-licit">Best</span>' : ""}</td>
        <td>${r.inertia.toFixed(1)}</td>
        <td>${r.silhouette.toFixed(3)}</td>
        <td>${r.dbi.toFixed(3)}</td>
        <td><button class="btn btn-xs" data-select-k="${r.k}">Select</button></td>
      `;
      tr.querySelector("button").addEventListener("click", () => {
        state.userPinnedK = true;
        els.inputK.value = r.k;
        els.sliderK.value = r.k;
        runClusteringAndValidation(false);
      });
      els.tableKSweepBody.appendChild(tr);
    });

    renderPCAScatter();

    const activeDefs = state.featureMatrixResult.activeDefs;
    Charts.drawClusterProfiles(els.canvasClusterProfiles, m.centroids, activeDefs);

    const thead = els.tableClusterProfiles.querySelector("thead");
    const tbody = els.tableClusterProfiles.querySelector("tbody");
    thead.innerHTML = `<tr><th>Cluster</th><th>Size</th><th>Behavioral Interpretation</th>${activeDefs
      .map((d) => `<th>${d.label} (z)</th>`)
      .join("")}</tr>`;

    tbody.innerHTML = "";
    m.centroids.forEach((cent, c) => {
      const tr = document.createElement("tr");
      const color = Charts.getClusterColor(c);
      tr.innerHTML = `
        <td><span class="pill" style="background:${color}22;color:${color};border:1px solid ${color}">C${c}</span></td>
        <td>${counts[c].toLocaleString()} (${((counts[c] / m.assignments.length) * 100).toFixed(1)}%)</td>
        <td><strong>${m.clusterNames[c]}</strong></td>
        ${cent.map((v) => `<td>${v >= 0 ? "+" : ""}${v.toFixed(2)}</td>`).join("")}
      `;
      tbody.appendChild(tr);
    });
  }

  function renderPCAScatter() {
    if (!state.model || !state.pca) return;
    const filter = els.pcaSubsetFilter.value;
    const nodes = state.engineered.nodes;
    const pts = [];

    for (let i = 0; i < nodes.length; i++) {
      const isFit = nodes[i].timeStep <= state.splitStep;
      if (filter === "fit" && !isFit) continue;
      if (filter === "holdout" && isFit) continue;
      pts.push({
        txId: nodes[i].txId,
        timeStep: nodes[i].timeStep,
        isFit,
        x: state.pca.coords[i][0],
        y: state.pca.coords[i][1],
        cluster: state.model.assignments[i],
        inDeg: nodes[i].features.in_degree,
        outDeg: nodes[i].features.out_degree,
        valProxy: nodes[i].features.total_value_proxy,
      });
    }

    state.pcaController.update(pts, state.model.centroids2D, state.selectedTxId);

    els.pcaLegend.innerHTML = "";
    for (let c = 0; c < state.selectedK; c++) {
      const item = document.createElement("span");
      item.className = "legend-item";
      item.innerHTML = `<span class="legend-swatch" style="background:${Charts.getClusterColor(c)}"></span>C${c}: ${state.model.clusterNames[c]}`;
      els.pcaLegend.appendChild(item);
    }
  }

  function runPostHocEvaluation() {
    const nodes = state.engineered.nodes;
    const assignments = state.model.assignments;
    const k = state.selectedK;

    let totalLicit = 0;
    let totalIllicit = 0;
    let totalUnknown = 0;
    const labelledTruth = [];
    const labelledClusters = [];

    const buckets = Array.from({ length: k }, (_, c) => ({
      cluster: c,
      profile: state.model.clusterNames[c],
      total: 0,
      licit: 0,
      illicit: 0,
      unknown: 0,
      fitLicit: 0,
      fitIllicit: 0,
      holdoutLicit: 0,
      holdoutIllicit: 0,
    }));

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const c = assignments[i];
      const b = buckets[c];
      const isFit = n.timeStep <= state.splitStep;
      b.total++;

      if (n.label === "illicit") {
        b.illicit++;
        totalIllicit++;
        if (isFit) b.fitIllicit++;
        else b.holdoutIllicit++;
        labelledTruth.push("illicit");
        labelledClusters.push(c);
      } else if (n.label === "licit") {
        b.licit++;
        totalLicit++;
        if (isFit) b.fitLicit++;
        else b.holdoutLicit++;
        labelledTruth.push("licit");
        labelledClusters.push(c);
      } else {
        b.unknown++;
        totalUnknown++;
      }
    }

    const totalLabelled = totalLicit + totalIllicit;
    const baselinePct = totalLabelled > 0 ? (totalIllicit / totalLabelled) * 100 : 0;

    const clusterStats = buckets.map((b) => {
      const labelled = b.licit + b.illicit;
      const illicitPct = labelled > 0 ? (b.illicit / labelled) * 100 : 0;
      const enrichment = baselinePct > 0 ? illicitPct / baselinePct : 0;
      const coveragePct = totalIllicit > 0 ? (b.illicit / totalIllicit) * 100 : 0;
      const fitLab = b.fitLicit + b.fitIllicit;
      const holdLab = b.holdoutLicit + b.holdoutIllicit;
      return {
        ...b,
        labelled,
        illicitPct,
        enrichment,
        coveragePct,
        fitIllicitPct: fitLab > 0 ? (b.fitIllicit / fitLab) * 100 : 0,
        holdoutIllicitPct: holdLab > 0 ? (b.holdoutIllicit / holdLab) * 100 : 0,
      };
    });

    const ari = MathML.adjustedRandIndex(labelledTruth, labelledClusters);
    const nmi = MathML.normalizedMutualInfo(labelledTruth, labelledClusters);

    let peak = clusterStats[0];
    clusterStats.forEach((s) => {
      if (s.enrichment > peak.enrichment) peak = s;
    });

    state.postHoc = {
      totalLicit,
      totalIllicit,
      totalUnknown,
      totalLabelled,
      baselinePct,
      ari,
      nmi,
      peak,
      clusterStats,
    };

    els.bannerObj3.textContent = `Peak ${peak.enrichment.toFixed(2)}× Illicit Enrichment (C${peak.cluster}) • ARI = ${ari.toFixed(3)}`;
    renderPostHocTab();
  }

  function buildGuidedCaseStudies() {
    const nodes = state.engineered.nodes;
    const assignments = state.model.assignments;
    const peakCluster = state.postHoc.peak.cluster;

    // 1. Illicit transaction in highest-enrichment cluster
    const caseIllicitPeak =
      nodes.find((n, i) => n.label === "illicit" && assignments[i] === peakCluster && n.outNeighbors.length > 0) ||
      nodes.find((n) => n.label === "illicit");

    // 2. Licit high-connectivity hub
    const caseLicitHub = nodes
      .filter((n) => n.label === "licit")
      .sort((a, b) => (b.features.in_degree + b.features.out_degree) - (a.features.in_degree + a.features.out_degree))[0];

    // 3. Illicit holdout transaction (or different cluster)
    const caseIllicitHoldout =
      nodes.find((n, i) => n.label === "illicit" && n.timeStep > state.splitStep) ||
      nodes.find((n, i) => n.label === "illicit" && assignments[i] !== peakCluster);

    // 4. Standard Licit retail transaction
    const caseLicitRetail = nodes.find(
      (n) => n.label === "licit" && n.features.in_degree <= 2 && n.features.out_degree <= 2
    );

    const cases = [
      caseIllicitPeak && {
        title: "Case A: High-Risk Cluster Illicit",
        sub: `${caseIllicitPeak.txId} • C${assignments[caseIllicitPeak._index]} • OutDeg=${caseIllicitPeak.features.out_degree}`,
        txId: caseIllicitPeak.txId,
        label: "illicit",
      },
      caseLicitHub && {
        title: "Case B: Licit High-Degree Hub",
        sub: `${caseLicitHub.txId} • C${assignments[caseLicitHub._index]} • In/Out=${caseLicitHub.features.in_degree}/${caseLicitHub.features.out_degree}`,
        txId: caseLicitHub.txId,
        label: "licit",
      },
      caseIllicitHoldout && {
        title: "Case C: Temporal Holdout Illicit",
        sub: `${caseIllicitHoldout.txId} • t=${caseIllicitHoldout.timeStep} • C${assignments[caseIllicitHoldout._index]}`,
        txId: caseIllicitHoldout.txId,
        label: "illicit",
      },
      caseLicitRetail && {
        title: "Case D: Standard Licit Transfer",
        sub: `${caseLicitRetail.txId} • C${assignments[caseLicitRetail._index]} • Val=${caseLicitRetail.features.total_value_proxy.toFixed(2)}`,
        txId: caseLicitRetail.txId,
        label: "licit",
      },
    ].filter(Boolean);

    els.guidedCaseStudies.innerHTML = "";
    cases.forEach((cs) => {
      const btn = document.createElement("button");
      btn.className = "preset-btn";
      btn.innerHTML = `
        <strong>${cs.title} <span class="pill ${cs.label === "illicit" ? "pill-illicit" : "pill-licit"}">${cs.label}</span></strong>
        <small>${cs.sub}</small>
      `;
      btn.addEventListener("click", () => {
        els.caseClassFilter.value = "all";
        els.caseClusterFilter.value = "all";
        els.caseSearchTx.value = "";
        state.selectedTxId = cs.txId;
        renderCaseExplorerTable();
      });
      els.guidedCaseStudies.appendChild(btn);
    });
  }

  function renderPostHocTab() {
    const ph = state.postHoc;
    els.posthocBaseline.textContent = `${ph.baselinePct.toFixed(2)}%`;
    els.posthocAri.textContent = ph.ari.toFixed(4);
    els.posthocNmi.textContent = ph.nmi.toFixed(4);
    els.posthocPeakEnrich.textContent = `${ph.peak.enrichment.toFixed(2)}×`;
    els.posthocPeakCluster.textContent = `Cluster C${ph.peak.cluster} (${ph.peak.illicitPct.toFixed(1)}% illicit)`;
    els.posthocUnknownShare.textContent = `${((ph.totalUnknown / state.engineered.nodes.length) * 100).toFixed(1)}%`;

    els.tableContingencyBody.innerHTML = "";
    ph.clusterStats.forEach((s) => {
      const color = Charts.getClusterColor(s.cluster);
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><span class="pill" style="background:${color}22;color:${color};border:1px solid ${color}">C${s.cluster}</span></td>
        <td>${s.profile}</td>
        <td>${s.total.toLocaleString()}</td>
        <td>${s.licit.toLocaleString()}</td>
        <td><strong>${s.illicit.toLocaleString()}</strong></td>
        <td>${s.unknown.toLocaleString()}</td>
        <td><strong>${s.illicitPct.toFixed(2)}%</strong></td>
        <td><span class="pill ${s.enrichment >= 1.5 ? "pill-illicit" : "pill-unknown"}">${s.enrichment.toFixed(2)}×</span></td>
        <td>${s.coveragePct.toFixed(1)}%</td>
      `;
      els.tableContingencyBody.appendChild(tr);
    });

    Charts.drawEnrichmentChart(els.canvasEnrichmentChart, ph.clusterStats, ph.baselinePct);

    const prevFilter = els.caseClusterFilter.value;
    els.caseClusterFilter.innerHTML = '<option value="all">All Clusters</option>';
    for (let c = 0; c < state.selectedK; c++) {
      const opt = document.createElement("option");
      opt.value = String(c);
      opt.textContent = `Cluster C${c}`;
      els.caseClusterFilter.appendChild(opt);
    }
    if ([...els.caseClusterFilter.options].some((o) => o.value === prevFilter)) {
      els.caseClusterFilter.value = prevFilter;
    }

    buildGuidedCaseStudies();
    renderCaseExplorerTable();
  }

  function renderCaseExplorerTable() {
    if (!state.engineered || !state.model) return;
    const classFilter = els.caseClassFilter.value;
    const clusterFilter = els.caseClusterFilter.value;
    const query = (els.caseSearchTx.value || "").trim().toLowerCase();
    const nodes = state.engineered.nodes;
    const assignments = state.model.assignments;

    const matched = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const c = assignments[i];
      if (classFilter !== "all" && n.label !== classFilter) continue;
      if (clusterFilter !== "all" && String(c) !== clusterFilter) continue;
      if (query && !n.txId.toLowerCase().includes(query)) continue;
      matched.push({ node: n, cluster: c });
      if (matched.length >= 120) break;
    }

    if (!state.selectedTxId && matched.length > 0) {
      state.selectedTxId = matched[0].node.txId;
    }

    els.tableCaseExplorerBody.innerHTML = "";
    matched.forEach(({ node, cluster }) => {
      const tr = document.createElement("tr");
      if (node.txId === state.selectedTxId) tr.classList.add("selected-row");
      const splitStr = node.timeStep <= state.splitStep ? "Fit" : "Holdout";
      const labelClass =
        node.label === "illicit" ? "pill-illicit" : node.label === "licit" ? "pill-licit" : "pill-unknown";
      tr.innerHTML = `
        <td><code>${node.txId}</code></td>
        <td>t=${node.timeStep}</td>
        <td>${splitStr}</td>
        <td><strong>C${cluster}</strong></td>
        <td><span class="pill ${labelClass}">${node.label}</span></td>
        <td>${node.features.in_degree} / ${node.features.out_degree}</td>
        <td>${node.features.total_value_proxy.toFixed(2)}</td>
      `;
      tr.addEventListener("click", () => {
        state.selectedTxId = node.txId;
        renderCaseExplorerTable();
        renderSelectedTxInspector();
      });
      els.tableCaseExplorerBody.appendChild(tr);
    });

    renderSelectedTxInspector();
  }

  function renderSelectedTxInspector() {
    if (!state.engineered || !state.model) return;
    const idx = state.engineered.idToIdx.get(state.selectedTxId);
    if (idx === undefined) {
      Charts.drawEgoGraph(els.canvasEgoGraph, null, [], []);
      return;
    }

    const node = state.engineered.nodes[idx];
    const cluster = state.model.assignments[idx];
    const phCluster = state.postHoc.clusterStats[cluster];
    els.selectedTxBadge.textContent = `${node.txId} • Cluster C${cluster} • ${node.label.toUpperCase()}`;

    Charts.drawEgoGraph(els.canvasEgoGraph, node, state.engineered.nodes, state.model.assignments);

    const activeDefs = state.featureMatrixResult.activeDefs;
    const zRow = state.scaledMatrix[idx];
    const cent = state.model.centroids[cluster];

    // Identify top 2 defining features of this transaction matching its cluster
    const topDrivers = activeDefs
      .map((d, j) => ({ label: d.label, z: zRow[j], cz: cent[j] }))
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z))
      .slice(0, 2)
      .map((d) => `${d.label} (z=${d.z >= 0 ? "+" : ""}${d.z.toFixed(2)})`)
      .join(", ");

    els.txInspectorDetails.innerHTML = `
      <div>
        <strong>${node.txId}</strong> | Step <code>t=${node.timeStep}</code> (${
      node.timeStep <= state.splitStep ? "Development Fit" : "Temporal Holdout"
    }) | Cluster: <strong>C${cluster}</strong> (${state.model.clusterNames[cluster]}) | Post-Hoc Label: <strong>${node.label}</strong>
      </div>
      <div class="help-text" style="margin-top:4px;">
        <strong>Cluster Assignment Explanation:</strong> Closest Euclidean centroid is <strong>C${cluster}</strong> (${phCluster.enrichment.toFixed(2)}× illicit enrichment), driven primarily by ${topDrivers}.
      </div>
      <div class="tx-kv-grid">
        ${activeDefs
          .slice(0, 8)
          .map(
            (def, j) => `
          <div class="tx-kv">
            <span>${def.label}</span>
            <strong>z=${zRow[j].toFixed(2)} (μ=${cent[j].toFixed(2)})</strong>
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }

  function renderReportSummary() {
    if (!state.model || !state.postHoc) return;
    const ph = state.postHoc;
    const m = state.model;
    const srcDesc =
      state.rawDataset.sourceType === "csv"
        ? "uploaded Elliptic Bitcoin CSV files"
        : "the built-in synthetic Elliptic-schema benchmark generator";

    els.liveReportSummary.innerHTML = `
      <p><strong>Objective 1 — Feature Engineering:</strong> Aligned <strong>${state.aligned.stats.alignedTx.toLocaleString()}</strong> transactions and <strong>${state.aligned.stats.validEdges.toLocaleString()}</strong> directed edges from ${srcDesc}. Engineered <strong>${state.featureMatrixResult.activeDefs.length}</strong> active features spanning Transaction Frequency, Value Statistics, and Directed Graph Topology (development fit: <code>t=1..${state.splitStep}</code>, temporal holdout: <code>t=${state.splitStep + 1}..49</code>).</p>
      <p><strong>Objective 2 — k-Means Segmentation:</strong> Evaluated <code>K = 2..10</code> strictly without labels; Silhouette optimization recommended <strong>K = ${state.recommendedK}</strong>. The active model uses <strong>K = ${state.selectedK}</strong> with Fit Inertia (WCSS) = <strong>${m.fitInertia.toFixed(2)}</strong>, Silhouette Score = <strong>${m.silhouette.toFixed(3)}</strong>, and Davies–Bouldin Index = <strong>${m.dbi.toFixed(3)}</strong> (2D PCA variance retained for visualization: <strong>${(state.pca.totalExplained * 100).toFixed(1)}%</strong>).</p>
      <p><strong>Objective 3 — Post-Hoc Case-Study Validation:</strong> Joined <strong>${ph.totalLabelled.toLocaleString()}</strong> labelled transactions (${ph.totalIllicit.toLocaleString()} illicit, ${ph.totalLicit.toLocaleString()} licit; <strong>${ph.totalUnknown.toLocaleString()}</strong> unknown kept separate) after clustering. Labelled illicit baseline = <strong>${ph.baselinePct.toFixed(2)}%</strong>. Cluster <strong>C${ph.peak.cluster}</strong> (${ph.peak.profile}) achieved the highest illicit share at <strong>${ph.peak.illicitPct.toFixed(2)}%</strong> (<strong>${ph.peak.enrichment.toFixed(2)}×</strong> baseline, capturing <strong>${ph.peak.coveragePct.toFixed(1)}%</strong> of known illicit cases). Descriptive external metrics: ARI = <strong>${ph.ari.toFixed(4)}</strong>, NMI = <strong>${ph.nmi.toFixed(4)}</strong>.</p>
    `;
  }

  function downloadBlob(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function downloadSampleEllipticCSVs() {
    const sample = DatasetSim.generateSyntheticDataset(600, 101);
    const featLines = [];
    const classLines = ["txId,class"];
    const edgeLines = ["txId1,txId2"];

    sample.nodes.forEach((n) => {
      const id = n.txId.replace("tx_", "");
      const r = n.raw;
      // Produce 12 numeric feature columns in Elliptic format: txId, timeStep, f1..f12
      const cols = [
        id,
        n.timeStep,
        (Math.log1p(r.inputCount) - 1.2).toFixed(4),
        (Math.log1p(r.outputCount) - 1.2).toFixed(4),
        (Math.log1p(r.totalValueBtc) - 1.5).toFixed(4),
        (r.valueDispersion - 0.5).toFixed(4),
        (r.feeRatio * 100 - 0.5).toFixed(4),
        (r.localBurst - 1.5).toFixed(4),
        (r.valueDispersion * 0.8).toFixed(4),
        (Math.log1p(r.meanValueBtc)).toFixed(4),
        (r.localBurst * 0.4).toFixed(4),
        (r.feeRatio * 50).toFixed(4),
      ];
      featLines.push(cols.join(","));

      const cls = n.label === "illicit" ? "1" : n.label === "licit" ? "2" : "unknown";
      classLines.push(`${id},${cls}`);
    });

    sample.edges.forEach((e) => {
      edgeLines.push(`${e.source.replace("tx_", "")},${e.target.replace("tx_", "")}`);
    });

    downloadBlob("sample_elliptic_txs_features.csv", featLines.join("\n"), "text/csv");
    setTimeout(() => downloadBlob("sample_elliptic_txs_classes.csv", classLines.join("\n"), "text/csv"), 250);
    setTimeout(() => downloadBlob("sample_elliptic_txs_edgelist.csv", edgeLines.join("\n"), "text/csv"), 500);
  }

  function exportJSON() {
    if (!state.model || !state.postHoc) return;
    const payload = {
      project: "K-Means Clustering of Bitcoin Transaction Traffic Patterns for Monitoring and Analysis",
      timestamp: new Date().toISOString(),
      sourceType: state.rawDataset.sourceType,
      preprocessing: {
        splitStep: state.splitStep,
        log1p: els.optLog1p.checked,
        standardized: els.optStandardize.checked,
        excludeTimeStep: els.optExcludeTime.checked,
        causalGraph: els.optCausalGraph.checked,
        alignmentStats: state.aligned.stats,
      },
      features: state.featureMatrixResult.activeDefs.map((d) => d.key),
      internalValidation: {
        selectedK: state.selectedK,
        recommendedK: state.recommendedK,
        fitInertia: state.model.fitInertia,
        silhouette: state.model.silhouette,
        daviesBouldin: state.model.dbi,
        sweepK2to10: state.sweepResults,
      },
      postHocEvaluation: {
        baselineIllicitPct: state.postHoc.baselinePct,
        ari: state.postHoc.ari,
        nmi: state.postHoc.nmi,
        clusters: state.postHoc.clusterStats,
      },
    };
    downloadBlob("btc-kmeans-experiment.json", JSON.stringify(payload, null, 2), "application/json");
  }

  function exportCSV() {
    if (!state.engineered || !state.model) return;
    const header = ["txId", "timeStep", "split", "cluster", "clusterProfile", "postHocLabel", "inDegree", "outDegree", "totalValueProxy"];
    const lines = [header.join(",")];
    state.engineered.nodes.forEach((n, i) => {
      const c = state.model.assignments[i];
      lines.push(
        [
          n.txId,
          n.timeStep,
          n.timeStep <= state.splitStep ? "fit" : "holdout",
          c,
          `"${state.model.clusterNames[c]}"`,
          n.label,
          n.features.in_degree,
          n.features.out_degree,
          n.features.total_value_proxy.toFixed(4),
        ].join(",")
      );
    });
    downloadBlob("btc-kmeans-assignments.csv", lines.join("\n"), "text/csv");
  }

  function checkCsvInputsReady() {
    els.fileFeaturesStatus.textContent = els.fileFeatures.files[0]?.name || "Not selected";
    els.fileClassesStatus.textContent = els.fileClasses.files[0]?.name || "Not selected";
    els.fileEdgesStatus.textContent = els.fileEdges.files[0]?.name || "Not selected";
    els.btnLoadCsv.disabled = !(
      els.fileFeatures.files[0] &&
      els.fileClasses.files[0] &&
      els.fileEdges.files[0]
    );
  }

  function loadSyntheticAndRun(resetPin = true) {
    if (resetPin) state.userPinnedK = false;
    const count = Number(els.simNodeCount.value) || 2400;
    const seed = Number(els.simSeed.value) || 42;
    state.rawDataset = DatasetSim.generateSyntheticDataset(count, seed);
    state.selectedTxId = null;
    runDataAndFeatures();
  }

  function applyPreset(nodeCount, splitStep, jumpStep) {
    state.sourceMode = "synthetic";
    els.modeSynthetic.classList.add("active");
    els.modeCsv.classList.remove("active");
    els.syntheticControls.classList.remove("hidden");
    els.csvControls.classList.add("hidden");

    els.simNodeCount.value = nodeCount;
    els.simNodeCountVal.textContent = nodeCount.toLocaleString();
    els.splitTimestep.value = splitStep;
    els.splitTimestepVal.textContent =
      splitStep < 49 ? `1..${splitStep} (Holdout: ${splitStep + 1}..49)` : "1..49 (Full Fit)";
    els.optLog1p.checked = true;
    els.optStandardize.checked = true;
    els.optDropZerovar.checked = true;
    els.optExcludeTime.checked = true;
    els.optCausalGraph.checked = true;

    loadSyntheticAndRun(true);
    if (jumpStep) switchStep(jumpStep);
  }

  function bindEvents() {
    els.tabs.forEach((tab) => {
      tab.addEventListener("click", () => switchStep(tab.dataset.step));
    });

    els.objCards.forEach((card) => {
      card.addEventListener("click", () => switchStep(card.dataset.jumpStep));
    });

    els.presetTemporal.addEventListener("click", () => applyPreset(2400, 34, 3));
    els.presetFull.addEventListener("click", () => applyPreset(3200, 49, 3));
    els.presetFast.addEventListener("click", () => applyPreset(1200, 34, 3));
    els.btnDownloadSampleCsvs.addEventListener("click", downloadSampleEllipticCSVs);

    els.modeSynthetic.addEventListener("click", () => {
      state.sourceMode = "synthetic";
      els.modeSynthetic.classList.add("active");
      els.modeCsv.classList.remove("active");
      els.syntheticControls.classList.remove("hidden");
      els.csvControls.classList.add("hidden");
    });

    els.modeCsv.addEventListener("click", () => {
      state.sourceMode = "csv";
      els.modeCsv.classList.add("active");
      els.modeSynthetic.classList.remove("active");
      els.csvControls.classList.remove("hidden");
      els.syntheticControls.classList.add("hidden");
    });

    els.simNodeCount.addEventListener("input", () => {
      els.simNodeCountVal.textContent = Number(els.simNodeCount.value).toLocaleString();
    });

    els.splitTimestep.addEventListener("input", () => {
      const v = Number(els.splitTimestep.value);
      els.splitTimestepVal.textContent = v < 49 ? `1..${v} (Holdout: ${v + 1}..49)` : "1..49 (Full Fit)";
    });

    els.btnRegenerateSim.addEventListener("click", () => loadSyntheticAndRun(true));
    els.btnRunPipeline.addEventListener("click", () => {
      runDataAndFeatures();
      switchStep(3);
    });
    els.btnRecomputeClustering.addEventListener("click", () => {
      state.userPinnedK = false;
      runDataAndFeatures();
      switchStep(3);
    });

    els.sliderK.addEventListener("input", () => {
      els.inputK.value = els.sliderK.value;
    });
    els.sliderK.addEventListener("change", () => {
      state.userPinnedK = true;
      runClusteringAndValidation(false);
    });
    els.inputK.addEventListener("change", () => {
      state.userPinnedK = true;
      els.sliderK.value = els.inputK.value;
      runClusteringAndValidation(false);
    });
    els.btnUseOptimalK.addEventListener("click", () => {
      state.userPinnedK = false;
      els.inputK.value = state.recommendedK;
      els.sliderK.value = state.recommendedK;
      runClusteringAndValidation(false);
    });
    els.btnFitKmeans.addEventListener("click", () => {
      state.userPinnedK = true;
      runClusteringAndValidation(false);
    });

    els.histFeatureSelect.addEventListener("change", renderSelectedFeatureHistogram);

    [els.optLog1p, els.optStandardize, els.optDropZerovar, els.optExcludeTime, els.optCausalGraph].forEach((cb) => {
      cb.addEventListener("change", runDataAndFeatures);
    });
    els.splitTimestep.addEventListener("change", runDataAndFeatures);

    els.pcaSubsetFilter.addEventListener("change", renderPCAScatter);
    els.btnResetPcaZoom.addEventListener("click", () => state.pcaController.resetView());

    els.caseSearchTx.addEventListener("input", renderCaseExplorerTable);
    els.caseClassFilter.addEventListener("change", renderCaseExplorerTable);
    els.caseClusterFilter.addEventListener("change", renderCaseExplorerTable);

    [els.fileFeatures, els.fileClasses, els.fileEdges].forEach((inp) => {
      inp.addEventListener("change", checkCsvInputsReady);
    });

    els.btnLoadCsv.addEventListener("click", async () => {
      els.btnLoadCsv.disabled = true;
      els.btnLoadCsv.textContent = "Parsing CSVs...";
      try {
        state.userPinnedK = false;
        const maxNodes = Number(els.csvMaxNodes.value) || 0;
        state.rawDataset = await Features.parseEllipticCSVs(
          els.fileFeatures.files[0],
          els.fileClasses.files[0],
          els.fileEdges.files[0],
          maxNodes
        );
        state.selectedTxId = null;
        runDataAndFeatures();
        switchStep(3);
      } catch (err) {
        alert(`Failed to parse CSV files: ${err.message}`);
      } finally {
        els.btnLoadCsv.disabled = false;
        els.btnLoadCsv.textContent = "Parse & Align CSV Files";
      }
    });

    els.btnPrintReport.addEventListener("click", () => window.print());
    els.btnExportJson.addEventListener("click", exportJSON);
    els.btnExportCsv.addEventListener("click", exportCSV);

    window.addEventListener("resize", () => {
      const activeTab = document.querySelector(".step-tab.active");
      if (activeTab) renderActiveStepCanvases(Number(activeTab.dataset.step));
    });
  }

  function init() {
    state.pcaController = Charts.createPCAScatterController(
      els.canvasPcaScatter,
      els.pcaTooltip,
      (txId) => {
        state.selectedTxId = txId;
        switchStep(4);
        renderCaseExplorerTable();
      }
    );
    bindEvents();
    loadSyntheticAndRun(true);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
