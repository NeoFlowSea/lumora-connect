/* One animation loop for the site pages. The order matters: first the smooth scroll moves the page, then the
   companion reads it, then the views draw. With separate loops they trail the text by a frame. */
type Tick = (now: number) => void;
const list: { order: number; fn: Tick }[] = [];
let raf = 0;

/** one frame; exported so that a check can play the page frame by frame */
export const frame = (now: number) => {
  for (const l of [...list]) l.fn(now);
};
const run = (now: number) => {
  raf = requestAnimationFrame(run);
  frame(now);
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

/** the light the companion carries, on the screen: the companion moves it, the views are lit by it */
export const lamp: { x: number; y: number; on: number; rgb: [number, number, number] } = { x: 0, y: 0, on: 0, rgb: [1, 0.68, 0.3] };
