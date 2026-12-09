/** Unweighted operation geometry; coefficients are applied only in the QK sum. */
export function measure(kind, first, second) {
  const x = Math.hypot(...first);
  const y = Math.hypot(...second);
  const dot = first.reduce((sum, component, index) => sum + component * second[index], 0);
  const area = kind === 'plane' ? first[0] * second[1] - first[1] * second[0] : 0;
  let angle = null;
  if (x && y) angle = kind === 'plane' ? Math.atan2(area, dot) : dot < 0 ? Math.PI : 0;
  return {x, y, angle, score: kind === 'plane' ? area : dot};
}

/** The archived selection split fixes which sign means a relation holds. */
export function relationHolds(sign, positiveMeansRelation) {
  return (sign > 0) === positiveMeansRelation;
}
