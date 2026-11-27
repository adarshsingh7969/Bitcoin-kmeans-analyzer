/**
 * dataset-sim.js
 * Generates a realistic synthetic Elliptic-schema Bitcoin transaction traffic dataset
 * with 49 temporal steps, directed payment-flow edges, behavioral traffic archetypes,
 * ~9.8% illicit rate among labelled transactions, and an ~77% unknown pool.
 */
window.BTCAnalyzer = window.BTCAnalyzer || {};

window.BTCAnalyzer.DatasetSim = (function () {
  const { mulberry32 } = window.BTCAnalyzer.MathML;

  function randNormal(rng, mu = 0, sigma = 1) {
    const u1 = Math.max(1e-9, rng());
    const u2 = rng();
    return mu + sigma * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  function clampPos(v, minVal = 0.0001) {
    return v < minVal ? minVal : v;
  }

  /**
   * Behavioral archetypes modeled on Bitcoin payment-flow traffic:
   * - retail: standard P2P transfers (moderate inputs/outputs, low degree)
   * - exchange_batch: high in-degree consolidation / payout hubs
   * - peel_fanout: high out-degree / rapid layering burst (enriched for illicit flows)
   * - whale_treasury: large value dispersion, infrequent, sparse edges
   * - dormant_dust: minimal activity, tiny value, low connectivity
   */
  const ARCHETYPES = [
    { name: "retail", weight: 0.42, illicitProb: 0.045 },
    { name: "exchange_batch", weight: 0.18, illicitProb: 0.055 },
    { name: "peel_fanout", weight: 0.14, illicitProb: 0.36 },
    { name: "whale_treasury", weight: 0.11, illicitProb: 0.085 },
    { name: "dormant_dust", weight: 0.15, illicitProb: 0.025 },
  ];

  function pickArchetype(rng) {
    let r = rng();
    for (const a of ARCHETYPES) {
      r -= a.weight;
      if (r <= 0) return a;
    }
    return ARCHETYPES[0];
  }

  function generateSyntheticDataset(nodeCount = 2400, seed = 42) {
    const rng = mulberry32(seed);
    const nodes = [];
    const nodesByStep = Array.from({ length: 50 }, () => []);

    for (let i = 0; i < nodeCount; i++) {
      const txId = `tx_${1000000 + i}`;
      const timeStep = 1 + Math.floor(rng() * 49);
      const arch = pickArchetype(rng);

      // Assign Elliptic-like partial labels (~22.8% labelled, ~77.2% unknown)
      const isLabelled = rng() < 0.23;
      let label = "unknown";
      if (isLabelled) {
        label = rng() < arch.illicitProb ? "illicit" : "licit";
      }

      // Raw attributes tailored to each traffic archetype
      let inputCount = 1;
      let outputCount = 2;
      let totalValueBtc = 1.0;
      let valueDispersion = 0.2;
      let feeRatio = 0.002;
      let localBurst = 1.0;

      switch (arch.name) {
        case "retail":
          inputCount = Math.max(1, Math.round(1 + rng() * 3));
          outputCount = Math.max(1, Math.round(1 + rng() * 2));
          totalValueBtc = clampPos(Math.exp(randNormal(rng, 0.2, 0.75)), 0.01);
          valueDispersion = clampPos(Math.abs(randNormal(rng, 0.35, 0.18)), 0.02);
          feeRatio = clampPos(Math.abs(randNormal(rng, 0.0025, 0.001)), 0.0002);
          localBurst = clampPos(1.2 + Math.abs(randNormal(rng, 0.6, 0.4)), 0.5);
          break;
        case "exchange_batch":
          inputCount = Math.max(4, Math.round(6 + Math.abs(randNormal(rng, 8, 5))));
          outputCount = Math.max(5, Math.round(8 + Math.abs(randNormal(rng, 10, 6))));
          totalValueBtc = clampPos(Math.exp(randNormal(rng, 3.1, 0.8)), 1.5);
          valueDispersion = clampPos(Math.abs(randNormal(rng, 1.4, 0.45)), 0.1);
          feeRatio = clampPos(Math.abs(randNormal(rng, 0.0012, 0.0005)), 0.0001);
          localBurst = clampPos(4.5 + Math.abs(randNormal(rng, 2.2, 1.1)), 1.5);
          break;
        case "peel_fanout":
          inputCount = Math.max(1, Math.round(1 + rng() * 2));
          outputCount = Math.max(4, Math.round(5 + Math.abs(randNormal(rng, 9, 4))));
          totalValueBtc = clampPos(Math.exp(randNormal(rng, 1.8, 0.7)), 0.25);
          valueDispersion = clampPos(Math.abs(randNormal(rng, 2.1, 0.65)), 0.3);
          feeRatio = clampPos(Math.abs(randNormal(rng, 0.0065, 0.0025)), 0.0005);
          localBurst = clampPos(6.8 + Math.abs(randNormal(rng, 3.0, 1.4)), 2.5);
          break;
        case "whale_treasury":
          inputCount = Math.max(1, Math.round(1 + rng() * 3));
          outputCount = Math.max(1, Math.round(1 + rng() * 2));
          totalValueBtc = clampPos(Math.exp(randNormal(rng, 4.8, 0.75)), 15.0);
          valueDispersion = clampPos(Math.abs(randNormal(rng, 2.6, 0.7)), 0.4);
          feeRatio = clampPos(Math.abs(randNormal(rng, 0.0004, 0.0002)), 0.00005);
          localBurst = clampPos(0.8 + Math.abs(randNormal(rng, 0.4, 0.25)), 0.2);
          break;
        case "dormant_dust":
          inputCount = 1;
          outputCount = 1;
          totalValueBtc = clampPos(Math.exp(randNormal(rng, -3.2, 0.65)), 0.0002);
          valueDispersion = clampPos(Math.abs(randNormal(rng, 0.06, 0.03)), 0.005);
          feeRatio = clampPos(Math.abs(randNormal(rng, 0.015, 0.006)), 0.001);
          localBurst = clampPos(0.3 + Math.abs(randNormal(rng, 0.2, 0.15)), 0.05);
          break;
      }

      const node = {
        txId,
        timeStep,
        label,
        archetypeHint: arch.name, // Never exposed to ML or clustering!
        raw: {
          inputCount,
          outputCount,
          totalValueBtc,
          meanValueBtc: totalValueBtc / Math.max(1, outputCount),
          valueDispersion,
          feeRatio,
          localBurst,
        },
      };
      nodes.push(node);
      nodesByStep[timeStep].push(node);
    }

    // Generate directed payment-flow edges respecting temporal order (step_src <= step_dst)
    const edges = [];
    const seenEdges = new Set();

    function addEdge(srcId, dstId) {
      if (srcId === dstId) return;
      const key = `${srcId}->${dstId}`;
      if (!seenEdges.has(key)) {
        seenEdges.add(key);
        edges.push({ source: srcId, target: dstId });
      }
    }

    for (const node of nodes) {
      const t = node.timeStep;
      const samePool = nodesByStep[t];
      const prevPool = t > 1 ? nodesByStep[t - 1] : samePool;
      const nextPool = t < 49 ? nodesByStep[t + 1] : samePool;

      let targetIn = 1;
      let targetOut = 1;
      if (node.archetypeHint === "exchange_batch") {
        targetIn = 3 + Math.floor(rng() * 5);
        targetOut = 2 + Math.floor(rng() * 3);
      } else if (node.archetypeHint === "peel_fanout") {
        targetIn = 1 + Math.floor(rng() * 2);
        targetOut = 3 + Math.floor(rng() * 6);
      } else if (node.archetypeHint === "retail") {
        targetIn = rng() < 0.7 ? 1 : 2;
        targetOut = rng() < 0.7 ? 1 : 2;
      } else if (node.archetypeHint === "whale_treasury") {
        targetIn = rng() < 0.6 ? 1 : 0;
        targetOut = 1;
      } else {
        targetIn = rng() < 0.45 ? 1 : 0;
        targetOut = rng() < 0.45 ? 1 : 0;
      }

      for (let k = 0; k < targetIn; k++) {
        const pool = rng() < 0.65 ? samePool : prevPool;
        if (pool.length > 1) {
          const src = pool[Math.floor(rng() * pool.length)];
          addEdge(src.txId, node.txId);
        }
      }

      for (let k = 0; k < targetOut; k++) {
        const pool = rng() < 0.65 ? samePool : nextPool;
        if (pool.length > 1) {
          const dst = pool[Math.floor(rng() * pool.length)];
          addEdge(node.txId, dst.txId);
        }
      }
    }

    return {
      sourceType: "synthetic",
      nodes,
      edges,
    };
  }

  return {
    generateSyntheticDataset,
  };
})();
