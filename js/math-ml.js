/**
 * math-ml.js
 * Deterministic PRNG, preprocessing transforms, k-Means (k-means++),
 * internal validation metrics (Silhouette, Davies-Bouldin),
 * post-hoc external metrics (ARI, NMI), and exact 2D PCA via Jacobi eigensolver.
 */
window.BTCAnalyzer = window.BTCAnalyzer || {};

window.BTCAnalyzer.MathML = (function () {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mean(arr) {
    if (!arr.length) return 0;
    let s = 0;
    for (let i = 0; i < arr.length; i++) s += arr[i];
    return s / arr.length;
  }

  function std(arr, mu) {
    if (arr.length < 2) return 0;
    const m = mu !== undefined ? mu : mean(arr);
    let s = 0;
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i] - m;
      s += d * d;
    }
    return Math.sqrt(s / arr.length);
  }

  function sqDist(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) {
      const d = a[i] - b[i];
      s += d * d;
    }
    return s;
  }

  function euclidDist(a, b) {
    return Math.sqrt(sqDist(a, b));
  }

  /**
   * Fit standard scaler strictly on development (fit) matrix.
   */
  function fitScaler(matrix) {
    const n = matrix.length;
    const d = n > 0 ? matrix[0].length : 0;
    const means = new Array(d).fill(0);
    const stds = new Array(d).fill(1);

    for (let j = 0; j < d; j++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += matrix[i][j];
      means[j] = s / Math.max(1, n);
    }

    for (let j = 0; j < d; j++) {
      let ss = 0;
      const m = means[j];
      for (let i = 0; i < n; i++) {
        const diff = matrix[i][j] - m;
        ss += diff * diff;
      }
      const sd = Math.sqrt(ss / Math.max(1, n));
      stds[j] = sd > 1e-12 ? sd : 0;
    }

    return { means, stds };
  }

  function transformScaler(matrix, scaler) {
    const { means, stds } = scaler;
    return matrix.map((row) =>
      row.map((v, j) => (stds[j] > 0 ? (v - means[j]) / stds[j] : 0))
    );
  }

  /**
   * k-Means++ centroid initialization.
   */
  function initKMeansPlusPlus(matrix, k, rng) {
    const n = matrix.length;
    const d = matrix[0].length;
    const centroids = [];
    const firstIdx = Math.floor(rng() * n);
    centroids.push(matrix[firstIdx].slice());

    const minDistSq = new Float64Array(n).fill(Infinity);

    for (let c = 1; c < k; c++) {
      const prev = centroids[c - 1];
      let sumSq = 0;
      for (let i = 0; i < n; i++) {
        const distSq = sqDist(matrix[i], prev);
        if (distSq < minDistSq[i]) minDistSq[i] = distSq;
        sumSq += minDistSq[i];
      }

      if (sumSq <= 1e-12) {
        centroids.push(matrix[Math.floor(rng() * n)].slice());
        continue;
      }

      let target = rng() * sumSq;
      let chosen = n - 1;
      for (let i = 0; i < n; i++) {
        target -= minDistSq[i];
        if (target <= 0) {
          chosen = i;
          break;
        }
      }
      centroids.push(matrix[chosen].slice());
    }

    return centroids.map((c) => {
      const out = new Array(d);
      for (let j = 0; j < d; j++) out[j] = c[j];
      return out;
    });
  }

  function runSingleKMeans(matrix, k, maxIter, rng) {
    const n = matrix.length;
    const d = matrix[0].length;
    let centroids = initKMeansPlusPlus(matrix, k, rng);
    const assignments = new Int32Array(n);
    const pointDistSq = new Float64Array(n);
    let inertia = Infinity;

    for (let iter = 0; iter < maxIter; iter++) {
      let changed = 0;
      inertia = 0;
      const counts = new Int32Array(k);
      const sums = Array.from({ length: k }, () => new Float64Array(d));

      for (let i = 0; i < n; i++) {
        const x = matrix[i];
        let bestC = 0;
        let bestDist = Infinity;
        for (let c = 0; c < k; c++) {
          const dist = sqDist(x, centroids[c]);
          if (dist < bestDist) {
            bestDist = dist;
            bestC = c;
          }
        }
        if (assignments[i] !== bestC) {
          assignments[i] = bestC;
          changed++;
        }
        pointDistSq[i] = bestDist;
        inertia += bestDist;
        counts[bestC]++;
        for (let j = 0; j < d; j++) sums[bestC][j] += x[j];
      }

      for (let c = 0; c < k; c++) {
        if (counts[c] > 0) {
          for (let j = 0; j < d; j++) {
            centroids[c][j] = sums[c][j] / counts[c];
          }
        } else {
          // Reassign empty cluster to farthest point
          let maxIdx = 0;
          let maxD = -1;
          for (let i = 0; i < n; i++) {
            if (pointDistSq[i] > maxD) {
              maxD = pointDistSq[i];
              maxIdx = i;
            }
          }
          centroids[c] = matrix[maxIdx].slice();
        }
      }

      if (changed === 0 && iter > 0) break;
    }

    return { centroids, assignments: Array.from(assignments), inertia };
  }

  function kmeans(matrix, k, { nInit = 5, maxIter = 80, seed = 42 } = {}) {
    if (!matrix.length) return { centroids: [], assignments: [], inertia: 0 };
    const rng = mulberry32(seed + k * 997);
    let best = null;
    for (let r = 0; r < nInit; r++) {
      const res = runSingleKMeans(matrix, k, maxIter, rng);
      if (!best || res.inertia < best.inertia) {
        best = res;
      }
    }
    return best;
  }

  function assignCentroids(matrix, centroids) {
    const k = centroids.length;
    const assignments = new Array(matrix.length);
    let inertia = 0;
    for (let i = 0; i < matrix.length; i++) {
      let bestC = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const d = sqDist(matrix[i], centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
        }
      }
      assignments[i] = bestC;
      inertia += bestDist;
    }
    return { assignments, inertia };
  }

  /**
   * Silhouette coefficient (deterministic stratified sample if N > sampleCap for responsiveness).
   */
  function silhouetteScore(matrix, assignments, k, sampleCap = 650, seed = 42) {
    const n = matrix.length;
    if (n < 2 || k < 2) return 0;

    let indices = [];
    if (n <= sampleCap) {
      for (let i = 0; i < n; i++) indices.push(i);
    } else {
      const rng = mulberry32(seed + 1337);
      const step = n / sampleCap;
      for (let i = 0; i < sampleCap; i++) {
        const idx = Math.min(n - 1, Math.floor(i * step + rng() * step));
        indices.push(idx);
      }
    }

    const m = indices.length;
    let totalSil = 0;

    for (let ii = 0; ii < m; ii++) {
      const i = indices[ii];
      const ci = assignments[i];
      const clusterSums = new Float64Array(k);
      const clusterCounts = new Int32Array(k);

      for (let jj = 0; jj < m; jj++) {
        if (ii === jj) continue;
        const j = indices[jj];
        const cj = assignments[j];
        clusterSums[cj] += euclidDist(matrix[i], matrix[j]);
        clusterCounts[cj]++;
      }

      const a = clusterCounts[ci] > 0 ? clusterSums[ci] / clusterCounts[ci] : 0;
      let b = Infinity;
      for (let c = 0; c < k; c++) {
        if (c === ci || clusterCounts[c] === 0) continue;
        const avgD = clusterSums[c] / clusterCounts[c];
        if (avgD < b) b = avgD;
      }

      if (b === Infinity) continue;
      const denom = Math.max(a, b);
      totalSil += denom > 1e-12 ? (b - a) / denom : 0;
    }

    return totalSil / m;
  }

  /**
   * Davies-Bouldin Index (lower is better).
   */
  function daviesBouldinIndex(matrix, assignments, centroids, k) {
    if (k < 2 || !matrix.length) return 0;
    const scatter = new Float64Array(k);
    const counts = new Int32Array(k);

    for (let i = 0; i < matrix.length; i++) {
      const c = assignments[i];
      scatter[c] += euclidDist(matrix[i], centroids[c]);
      counts[c]++;
    }

    for (let c = 0; c < k; c++) {
      scatter[c] = counts[c] > 0 ? scatter[c] / counts[c] : 0;
    }

    let dbSum = 0;
    let validClusters = 0;
    for (let i = 0; i < k; i++) {
      if (counts[i] === 0) continue;
      let maxRatio = 0;
      for (let j = 0; j < k; j++) {
        if (i === j || counts[j] === 0) continue;
        const distCentroids = euclidDist(centroids[i], centroids[j]);
        if (distCentroids > 1e-12) {
          const ratio = (scatter[i] + scatter[j]) / distCentroids;
          if (ratio > maxRatio) maxRatio = ratio;
        }
      }
      dbSum += maxRatio;
      validClusters++;
    }

    return validClusters > 0 ? dbSum / validClusters : 0;
  }

  /**
   * 2D PCA via covariance matrix + Jacobi eigenvalue decomposition.
   * Fit exclusively on `fitMatrix`, then project `allMatrix`.
   */
  function computePCA2D(fitMatrix, allMatrix) {
    const n = fitMatrix.length;
    const d = n > 0 ? fitMatrix[0].length : 0;
    if (d < 2 || n < 2) {
      return {
        coords: allMatrix.map((r) => [r[0] || 0, r[1] || 0]),
        explainedRatio: [1, 0],
        totalExplained: 1,
      };
    }

    const colMeans = new Array(d).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < d; j++) colMeans[j] += fitMatrix[i][j];
    }
    for (let j = 0; j < d; j++) colMeans[j] /= n;

    // Covariance matrix d x d
    const cov = Array.from({ length: d }, () => new Float64Array(d));
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < d; a++) {
        const va = fitMatrix[i][a] - colMeans[a];
        for (let b = a; b < d; b++) {
          cov[a][b] += va * (fitMatrix[i][b] - colMeans[b]);
        }
      }
    }
    const denom = Math.max(1, n - 1);
    for (let a = 0; a < d; a++) {
      for (let b = a; b < d; b++) {
        cov[a][b] /= denom;
        cov[b][a] = cov[a][b];
      }
    }

    // Jacobi eigenvalue algorithm
    const V = Array.from({ length: d }, (_, i) => {
      const row = new Float64Array(d);
      row[i] = 1;
      return row;
    });

    const maxSweeps = 40;
    for (let sweep = 0; sweep < maxSweeps; sweep++) {
      let maxOff = 0;
      let p = 0;
      let q = 1;
      for (let i = 0; i < d; i++) {
        for (let j = i + 1; j < d; j++) {
          const val = Math.abs(cov[i][j]);
          if (val > maxOff) {
            maxOff = val;
            p = i;
            q = j;
          }
        }
      }
      if (maxOff < 1e-10) break;

      const app = cov[p][p];
      const aqq = cov[q][q];
      const apq = cov[p][q];
      const tau = (aqq - app) / (2 * apq);
      const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
      const c = 1 / Math.sqrt(1 + t * t);
      const s = t * c;

      cov[p][p] = app - t * apq;
      cov[q][q] = aqq + t * apq;
      cov[p][q] = 0;
      cov[q][p] = 0;

      for (let r = 0; r < d; r++) {
        if (r !== p && r !== q) {
          const arp = cov[r][p];
          const arq = cov[r][q];
          cov[r][p] = cov[p][r] = c * arp - s * arq;
          cov[r][q] = cov[q][r] = s * arp + c * arq;
        }
        const vrp = V[r][p];
        const vrq = V[r][q];
        V[r][p] = c * vrp - s * vrq;
        V[r][q] = s * vrp + c * vrq;
      }
    }

    const eigenPairs = [];
    let totalVar = 0;
    for (let j = 0; j < d; j++) {
      const lam = Math.max(0, cov[j][j]);
      totalVar += lam;
      eigenPairs.push({ lambda: lam, vec: V.map((row) => row[j]) });
    }
    eigenPairs.sort((a, b) => b.lambda - a.lambda);

    const pc1 = eigenPairs[0].vec;
    const pc2 = eigenPairs[1].vec;
    const explainedRatio = [
      totalVar > 0 ? eigenPairs[0].lambda / totalVar : 0,
      totalVar > 0 ? eigenPairs[1].lambda / totalVar : 0,
    ];

    const coords = allMatrix.map((row) => {
      let x = 0;
      let y = 0;
      for (let j = 0; j < d; j++) {
        const centered = row[j] - colMeans[j];
        x += centered * pc1[j];
        y += centered * pc2[j];
      }
      return [x, y];
    });

    return {
      coords,
      explainedRatio,
      totalExplained: explainedRatio[0] + explainedRatio[1],
    };
  }

  /**
   * Adjusted Rand Index (ARI) between binary/categorical ground truth and cluster assignments.
   */
  function adjustedRandIndex(labels, clusters) {
    const n = labels.length;
    if (n < 2) return 0;

    const labelMap = new Map();
    const clusterMap = new Map();
    const contingency = new Map();

    for (let i = 0; i < n; i++) {
      const l = labels[i];
      const c = clusters[i];
      labelMap.set(l, (labelMap.get(l) || 0) + 1);
      clusterMap.set(c, (clusterMap.get(c) || 0) + 1);
      const key = `${l}|${c}`;
      contingency.set(key, (contingency.get(key) || 0) + 1);
    }

    const comb2 = (x) => (x * (x - 1)) / 2;
    let sumComb = 0;
    for (const v of contingency.values()) sumComb += comb2(v);
    let sumA = 0;
    for (const v of labelMap.values()) sumA += comb2(v);
    let sumB = 0;
    for (const v of clusterMap.values()) sumB += comb2(v);

    const totalComb = comb2(n);
    if (totalComb === 0) return 0;
    const expected = (sumA * sumB) / totalComb;
    const maxIndex = 0.5 * (sumA + sumB);
    const denom = maxIndex - expected;
    return Math.abs(denom) > 1e-12 ? (sumComb - expected) / denom : 0;
  }

  /**
   * Normalized Mutual Information (NMI) using arithmetic average entropy normalization.
   */
  function normalizedMutualInfo(labels, clusters) {
    const n = labels.length;
    if (n < 2) return 0;

    const labelCounts = new Map();
    const clusterCounts = new Map();
    const jointCounts = new Map();

    for (let i = 0; i < n; i++) {
      const l = labels[i];
      const c = clusters[i];
      labelCounts.set(l, (labelCounts.get(l) || 0) + 1);
      clusterCounts.set(c, (clusterCounts.get(c) || 0) + 1);
      const key = `${l}|${c}`;
      jointCounts.set(key, (jointCounts.get(key) || 0) + 1);
    }

    let mi = 0;
    for (const [key, nij] of jointCounts.entries()) {
      const [l, c] = key.split("|");
      const ni = labelCounts.get(l);
      const nj = clusterCounts.get(Number(c));
      if (nij > 0 && ni > 0 && nj > 0) {
        mi += (nij / n) * Math.log((n * nij) / (ni * nj));
      }
    }

    let hL = 0;
    for (const ni of labelCounts.values()) {
      const p = ni / n;
      if (p > 0) hL -= p * Math.log(p);
    }

    let hC = 0;
    for (const nj of clusterCounts.values()) {
      const p = nj / n;
      if (p > 0) hC -= p * Math.log(p);
    }

    const denom = 0.5 * (hL + hC);
    return denom > 1e-12 ? mi / denom : 0;
  }

  return {
    mulberry32,
    mean,
    std,
    fitScaler,
    transformScaler,
    kmeans,
    assignCentroids,
    silhouetteScore,
    daviesBouldinIndex,
    computePCA2D,
    adjustedRandIndex,
    normalizedMutualInfo,
  };
})();
