"""Split a run of chapters into the fewest files under a size limit, as evenly as can be (not 120 and then 4)."""
import json, math


def balanced(chs, limit, cut_ok=None):
    """chs in order → lists of them. cut_ok(prev, next) says where a cut is welcome (a new year, a new chapter);
    the cut goes to the welcome place nearest an even share, if there's one near enough."""
    sizes = [len(json.dumps(c, ensure_ascii=False).encode()) for c in chs]
    total = sum(sizes)
    n = max(1, math.ceil(total / limit))
    while True:
        target, parts, cur, acc, i = total / n, [], [], 0, 0
        cuts, run = [], 0
        for k, s in enumerate(sizes):
            run += s
            if len(cuts) < n - 1 and run >= target * (len(cuts) + 1) and k < len(chs) - 1:
                best = k
                if cut_ok:                                  # a welcome cut within a sixth of a share either way
                    near = [j for j in range(max(0, k - len(chs) // (6 * n)), min(len(chs) - 1, k + len(chs) // (6 * n)) + 1)
                            if cut_ok(chs[j], chs[j + 1])]
                    if near: best = min(near, key=lambda j: abs(j - k))
                cuts.append(best)
        edges = [-1] + sorted(set(cuts)) + [len(chs) - 1]
        parts = [chs[a + 1:b + 1] for a, b in zip(edges, edges[1:]) if b > a]
        if all(sum(sizes[chs.index(p[0]):chs.index(p[0]) + len(p)]) <= limit * 1.1 for p in parts) or n > len(chs):
            return parts
        n += 1
