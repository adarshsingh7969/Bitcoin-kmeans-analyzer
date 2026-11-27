/**
 * features.js
 * Data alignment, Elliptic CSV parser, directed graph topology calculation,
 * and feature engineering across Frequency, Value, and Network Topology families.
 */
window.BTCAnalyzer = window.BTCAnalyzer || {};

window.BTCAnalyzer.Features = (function () {
  const { mean, std } = window.BTCAnalyzer.MathML;

  const FEATURE_DEFINITIONS = [
    // Family 1: Transaction Frequency
    { key: "input_count", label: "Input Count", family: "frequency", nonNegative: true, desc: "Number of consumed inputs / activity count" },
    { key: "output_count", label: "Output Count", family: "frequency", nonNegative: true, desc: "Number of created outputs / fan-out count" },
    { key: "neighbor_activity", label: "1-Hop Neighbor Activity", family: "frequency", nonNegative: true, desc: "Sum of neighbor degrees in local flow window" },
    { key: "local_burst", label: "Local Flow Burst", family: "frequency", nonNegative: true, desc: "Transaction participation rate in local time step" },

    // Family 2: Transaction Value
    { key: "total_value_proxy", label: "Total Value Proxy", family: "value", nonNegative: true, desc: "Aggregate transferred value / magnitude proxy" },
    { key: "mean_value_proxy", label: "Mean Value per Output", family: "value", nonNegative: true, desc: "Average value scale per output leg" },
    { key: "value_dispersion", label: "Value Dispersion", family: "value", nonNegative: true, desc: "Spread / variability across input-output values" },
    { key: "fee_ratio", label: "Fee-to-Value Ratio", family: "value", nonNegative: true, desc: "Transaction fee intensity relative to value" },

    // Family 3: Network Topology
    { key: "in_degree", label: "Graph In-Degree", family: "topology", nonNegative: true, desc: "Directed incoming payment-flow links" },
    { key: "out_degree", label: "Graph Out-Degree", family: "topology", nonNegative: true, desc: "Directed outgoing payment-flow links" },
    { key: "degree_balance", label: "In/Out Degree Balance", family: "topology", nonNegative: false, desc: "(out_deg - in_deg) / (total_deg + 1)" },
    { key: "local_clustering", label: "Local Clustering Coeff", family: "topology", nonNegative: true, desc: "Triadic closure among 1-hop undirected neighbors" },
    { key: "pagerank_proxy", label: "PageRank Centrality (×10⁴)", family: "topology", nonNegative: true, desc: "Iterative directed flow centrality" },
  ];

  function mapEllipticLabel(raw) {
    const val = String(raw || "").trim().toLowerCase();
    if (val === "1" || val === "illicit") return "illicit";
    if (val === "2" || val === "licit") return "licit";
    return "unknown";
  }

  /**
   * Parse Elliptic CSVs:
   * - features: txId, timeStep, f1..f165 (headerless or headered)
   * - classes: txId, class ('1', '2', 'unknown')
   * - edgelist: txId1, txId2
   */
  async function parseEllipticCSVs(featuresFile, classesFile, edgesFile, maxNodes = 15000) {
    const [featText, classText, edgeText] = await Promise.all([
      featuresFile.text(),
      classesFile.text(),
      edgesFile.text(),
    ]);

    // 1. Parse classes
    const classMap = new Map();
    const classLines = classText.split(/\r?\n/);
    for (let i = 0; i < classLines.length; i++) {
      const line = classLines[i].trim();
      if (!line) continue;
      const parts = line.split(",");
      if (i === 0 && isNaN(Number(parts[0]))) continue; // header
      if (parts.length >= 2) {
        classMap.set(parts[0].trim(), mapEllipticLabel(parts[1]));
      }
    }

    // 2. Parse features (with optional stratified sampling across time steps if very large)
    const featLines = featText.split(/\r?\n/);
    const parsedRows = [];
    for (let i = 0; i < featLines.length; i++) {
      const line = featLines[i].trim();
      if (!line) continue;
      const parts = line.split(",");
      if (i === 0 && isNaN(Number(parts[0]))) continue; // header if present
      if (parts.length < 10) continue;
      parsedRows.push(parts);
    }

    let selectedRows = parsedRows;
    if (maxNodes > 0 && parsedRows.length > maxNodes) {
      // Deterministic stride sampling across the file (preserves all 49 time steps)
      const stride = parsedRows.length / maxNodes;
      selectedRows = [];
      for (let i = 0; i < maxNodes; i++) {
        selectedRows.push(parsedRows[Math.floor(i * stride)]);
      }
    }

    const nodes = [];
    const keptIds = new Set();
    for (const parts of selectedRows) {
      const txId = parts[0].trim();
      const timeStep = Math.max(1, Math.min(49, Math.round(Number(parts[1]) || 1)));
      // Elliptic features are standardized anonymized local/aggregated features (cols 2..166).
      // We derive stable non-negative behavioral proxies from distinct local feature groups
      // while computing exact graph topology directly from the directed edge list.
      const fNums = [];
      for (let k = 2; k < Math.min(parts.length, 96); k++) {
        const v = Number(parts[k]);
        fNums.push(Number.isFinite(v) ? v : 0);
      }
      const sliceAbsMean = (start, end) => {
        let s = 0;
        let c = 0;
        for (let idx = start; idx < Math.min(end, fNums.length); idx++) {
          s += Math.abs(fNums[idx]);
          c++;
        }
        return c > 0 ? s / c : 0;
      };
      const sliceStd = (start, end) => {
        const sub = fNums.slice(start, Math.min(end, fNums.length));
        return sub.length ? std(sub) : 0;
      };

      const inputCount = Math.max(1, Math.round(1 + Math.exp(Math.min(4, fNums[1] || 0))));
      const outputCount = Math.max(1, Math.round(1 + Math.exp(Math.min(4, fNums[2] || 0))));
      const totalValueBtc = Math.exp(Math.min(6, Math.max(-4, (fNums[3] || 0) * 0.8 + sliceAbsMean(4, 15))));
      const valueDispersion = sliceStd(10, 35) + 0.05;
      const feeRatio = 0.001 + 0.01 * (1 / (1 + Math.exp(-(fNums[5] || 0))));
      const localBurst = 0.5 + sliceAbsMean(35, 65) * 2.5;

      keptIds.add(txId);
      nodes.push({
        txId,
        timeStep,
        label: classMap.get(txId) || "unknown",
        raw: {
          inputCount,
          outputCount,
          totalValueBtc,
          meanValueBtc: totalValueBtc / Math.max(1, outputCount),
          valueDispersion,
          feeRatio,
          localBurst,
        },
      });
    }

    // 3. Parse edgelist & keep edges aligned to loaded nodes
    const edges = [];
    const edgeLines = edgeText.split(/\r?\n/);
    let totalParsedEdges = 0;
    for (let i = 0; i < edgeLines.length; i++) {
      const line = edgeLines[i].trim();
      if (!line) continue;
      const parts = line.split(",");
      if (i === 0 && isNaN(Number(parts[0]))) continue;
      if (parts.length >= 2) {
        totalParsedEdges++;
        const src = parts[0].trim();
        const dst = parts[1].trim();
        if (keptIds.has(src) && keptIds.has(dst)) {
          edges.push({ source: src, target: dst });
        }
      }
    }

    return {
      sourceType: "csv",
      nodes,
      edges,
      totalFileNodes: parsedRows.length,
      totalFileEdges: totalParsedEdges,
    };
  }

  /**
   * Align IDs, deduplicate transactions, drop malformed rows & dangling edges.
   */
  function alignAndValidate(rawNodes, rawEdges) {
    const nodeMap = new Map();
    let droppedDuplicateNodes = 0;
    let droppedMalformed = 0;

    for (const n of rawNodes) {
      if (!n || !n.txId || !Number.isFinite(n.timeStep)) {
        droppedMalformed++;
        continue;
      }
      if (nodeMap.has(n.txId)) {
        droppedDuplicateNodes++;
        continue;
      }
      nodeMap.set(n.txId, n);
    }

    const validEdges = [];
    const seenEdges = new Set();
    let droppedEdges = 0;
    for (const e of rawEdges) {
      if (!e || !nodeMap.has(e.source) || !nodeMap.has(e.target) || e.source === e.target) {
        droppedEdges++;
        continue;
      }
      const key = `${e.source}->${e.target}`;
      if (seenEdges.has(key)) {
        droppedEdges++;
        continue;
      }
      seenEdges.add(key);
      validEdges.push(e);
    }

    const nodes = Array.from(nodeMap.values());
    return {
      nodes,
      edges: validEdges,
      stats: {
        alignedTx: nodes.length,
        validEdges: validEdges.length,
        droppedNodes: droppedDuplicateNodes + droppedMalformed,
        droppedEdges,
      },
    };
  }

  /**
   * Engineer Frequency, Value, and Directed Graph Topology features.
   * Respects temporal causality when causalGraph=true (future edges excluded from node neighborhood).
   */
  function engineerFeatures(nodes, edges, { causalGraph = true } = {}) {
    const n = nodes.length;
    const idToIdx = new Map();
    for (let i = 0; i < n; i++) idToIdx.set(nodes[i].txId, i);

    const inNeighbors = Array.from({ length: n }, () => []);
    const outNeighbors = Array.from({ length: n }, () => []);
    const undirectedNeighbors = Array.from({ length: n }, () => new Set());

    for (const e of edges) {
      const u = idToIdx.get(e.source);
      const v = idToIdx.get(e.target);
      if (u === undefined || v === undefined) continue;

      const tU = nodes[u].timeStep;
      const tV = nodes[v].timeStep;

      if (!causalGraph || tU <= tV) {
        inNeighbors[v].push(u);
        undirectedNeighbors[v].add(u);
      }
      if (!causalGraph || tV <= tU) {
        outNeighbors[u].push(v);
        undirectedNeighbors[u].add(v);
      }
    }

    // Power-iteration PageRank (12 iterations)
    const damping = 0.85;
    let pr = new Float64Array(n).fill(1 / Math.max(1, n));
    let prNext = new Float64Array(n);

    for (let iter = 0; iter < 12; iter++) {
      let sinkSum = 0;
      for (let i = 0; i < n; i++) {
        if (outNeighbors[i].length === 0) sinkSum += pr[i];
      }
      const base = (1 - damping + damping * sinkSum) / Math.max(1, n);
      prNext.fill(base);
      for (let i = 0; i < n; i++) {
        const out = outNeighbors[i];
        if (out.length === 0) continue;
        const share = (damping * pr[i]) / out.length;
        for (let k = 0; k < out.length; k++) {
          prNext[out[k]] += share;
        }
      }
      const tmp = pr;
      pr = prNext;
      prNext = tmp;
    }

    // Local clustering coefficient & 1-hop neighbor activity
    const enriched = nodes.map((node, i) => {
      const inDeg = inNeighbors[i].length;
      const outDeg = outNeighbors[i].length;
      const totalDeg = inDeg + outDeg;
      const degBalance = (outDeg - inDeg) / (totalDeg + 1);

      const neighArr = Array.from(undirectedNeighbors[i]);
      const kNeigh = neighArr.length;
      let neighborActivity = 0;
      for (let a = 0; a < kNeigh; a++) {
        const nb = neighArr[a];
        neighborActivity += inNeighbors[nb].length + outNeighbors[nb].length;
      }

      let triangles = 0;
      if (kNeigh >= 2 && kNeigh <= 40) {
        for (let a = 0; a < kNeigh; a++) {
          const setA = undirectedNeighbors[neighArr[a]];
          for (let b = a + 1; b < kNeigh; b++) {
            if (setA.has(neighArr[b])) triangles++;
          }
        }
      }
      const localClustering = kNeigh >= 2 ? (2 * triangles) / (kNeigh * (kNeigh - 1)) : 0;

      const r = node.raw;
      const features = {
        input_count: r.inputCount,
        output_count: r.outputCount,
        neighbor_activity: neighborActivity,
        local_burst: r.localBurst,
        total_value_proxy: r.totalValueBtc,
        mean_value_proxy: r.meanValueBtc,
        value_dispersion: r.valueDispersion,
        fee_ratio: r.feeRatio,
        in_degree: inDeg,
        out_degree: outDeg,
        degree_balance: degBalance,
        local_clustering: localClustering,
        pagerank_proxy: pr[i] * 10000,
      };

      return {
        ...node,
        inNeighbors: inNeighbors[i],
        outNeighbors: outNeighbors[i],
        features,
      };
    });

    return {
      nodes: enriched,
      idToIdx,
      featureDefs: FEATURE_DEFINITIONS,
    };
  }

  /**
   * Build feature matrix with active families, optional log1p skew handling,
   * zero-variance removal, and optional timeStep inclusion.
   */
  function buildFeatureMatrix(enrichedNodes, fitIndices, options) {
    const {
      families = { frequency: true, value: true, topology: true },
      useLog1p = true,
      dropZeroVar = true,
      excludeTimeStep = true,
    } = options;

    let candidateDefs = FEATURE_DEFINITIONS.filter((f) => families[f.family]);
    if (!excludeTimeStep) {
      candidateDefs = [
        ...candidateDefs,
        { key: "time_step", label: "Time Step", family: "temporal", nonNegative: true, desc: "Temporal window index (1..49)" },
      ];
    }

    const rawExtract = (node, key) => (key === "time_step" ? node.timeStep : node.features[key]);

    // Compute raw summary stats & check variance strictly on fitIndices
    const stats = [];
    const activeDefs = [];

    for (const def of candidateDefs) {
      const fitRawVals = fitIndices.map((idx) => rawExtract(enrichedNodes[idx], def.key));
      const fitTransformed = fitRawVals.map((v) => (useLog1p && def.nonNegative ? Math.log1p(Math.max(0, v)) : v));

      const rawMean = mean(fitRawVals);
      const rawStd = std(fitRawVals, rawMean);
      const transStd = std(fitTransformed);

      let minV = Infinity;
      let maxV = -Infinity;
      for (const v of fitRawVals) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }

      const isZeroVar = dropZeroVar && transStd < 1e-9;
      stats.push({
        key: def.key,
        label: def.label,
        family: def.family,
        rawMean,
        rawStd,
        rawMin: minV,
        rawMax: maxV,
        transformedStd: transStd,
        logApplied: useLog1p && def.nonNegative,
        kept: !isZeroVar,
      });

      if (!isZeroVar) {
        activeDefs.push(def);
      }
    }

    const allMatrix = enrichedNodes.map((node) =>
      activeDefs.map((def) => {
        const v = rawExtract(node, def.key);
        return useLog1p && def.nonNegative ? Math.log1p(Math.max(0, v)) : v;
      })
    );

    return {
      activeDefs,
      stats,
      allMatrix,
    };
  }

  return {
    FEATURE_DEFINITIONS,
    parseEllipticCSVs,
    alignAndValidate,
    engineerFeatures,
    buildFeatureMatrix,
  };
})();
