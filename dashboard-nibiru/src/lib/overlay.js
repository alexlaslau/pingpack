// Potrivește o imagine (planul festivalului) peste hartă din 3 perechi de puncte:
// același loc pe imagine (u, v) și pe hartă (x, y pe ecran). Transformarea afină acoperă mutare, rotire și scară.
export function solveAffine(pairs) {
  const [p1, p2, p3] = pairs;
  const det = p1.u * (p2.v - p3.v) - p1.v * (p2.u - p3.u) + (p2.u * p3.v - p3.u * p2.v);
  if (Math.abs(det) < 1e-9) return null;
  const solve = (k1, k2, k3) => [
    (k1 * (p2.v - p3.v) - p1.v * (k2 - k3) + (k2 * p3.v - k3 * p2.v)) / det,
    (p1.u * (k2 - k3) - k1 * (p2.u - p3.u) + (p2.u * k3 - p3.u * k2)) / det,
    (p1.u * (p2.v * k3 - p3.v * k2) - p1.v * (p2.u * k3 - p3.u * k2) + k1 * (p2.u * p3.v - p3.u * p2.v)) / det,
  ];
  const [a, c, e] = solve(p1.x, p2.x, p3.x);
  const [b, d, f] = solve(p1.y, p2.y, p3.y);
  return { a, b, c, d, e, f };
}

export function apply({ a, b, c, d, e, f }, { u, v }) {
  return { x: a * u + c * v + e, y: b * u + d * v + f };
}
