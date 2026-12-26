/* One animation loop for the site pages. The order matters: first the smooth scroll moves the page, then the
   guide cursor reads it, then the 3D scene draws. With separate loops the 3D things trail the text by a frame. */
type Tick = (now: number) => void;
const list: { order: number; fn: Tick }[] = [];
let raf = 0;

const run = (now: number) => {
  raf = requestAnimationFrame(run);
  for (const l of [...list]) l.fn(now);
};

export function onTick(fn: Tick, order: 0 | 1 | 2): () => void {
  const item = { order, fn };
  list.push(item);
  list.sort((a, b) => a.order - b.order);
  if (!raf) raf = requestAnimationFrame(run);
  return () => {
    list.splice(list.indexOf(item), 1);
    if (!list.length) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}
