/** Conta do tapinha: de onde sai o braço, para que lado e até onde, para a pata cair em cima do mouse ou do dedo. */
export function swat(to: { x: number; y: number }, bases: { x: number; y: number }[], max: number, min: number) {
  const base = bases.reduce((a, b) => (Math.abs(b.x - to.x) < Math.abs(a.x - to.x) ? b : a));
  const dx = to.x - base.x;
  const dy = Math.min(to.y - base.y, -1); // o braço nunca vai para baixo
  const deg = Math.max(-65, Math.min(65, (Math.atan2(dx, -dy) * 180) / Math.PI));
  return { base, deg, len: Math.max(min, Math.min(max, Math.hypot(dx, dy))) };
}
