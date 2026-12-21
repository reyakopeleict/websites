// The slab that rests on "You can lean on us". Press it and the letters give a little, then push back.
export function lean() {
  const slab = document.querySelector('.lean-slab');
  const prompt = slab.querySelector('.lean-prompt');
  const title = document.querySelector('#lean-title');
  const { stand } = title;
  const announce = document.querySelector('#announce');
  const place = () => {
    // the slab always lies on the tallest letter of the first line
    const top = Math.min(...stand.letters.map((l) => l.base - l.h * l.cap));
    slab.style.transform = `translateY(${top}px)`;
  };
  stand.onstep = place;
  place();
  new ResizeObserver(place).observe(title);

  const idle = prompt.textContent;
  let timer;
  let held = false;
  const press = (at) => {
    held = true;
    clearTimeout(timer);
    stand.setLevel(0.8, at);
    prompt.textContent = announce.textContent = 'Still standing.';
  };
  const release = () => {
    if (!held) return;
    held = false;
    stand.setLevel(1);
    timer = setTimeout(() => { prompt.textContent = idle; }, 1400);
  };
  slab.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    slab.setPointerCapture(e.pointerId); // the slab sinks away from the pointer; keep holding it
    const box = slab.getBoundingClientRect();
    press((e.clientX - box.left) / box.width);
  });
  for (const type of ['pointerup', 'lostpointercapture', 'pointercancel', 'blur']) slab.addEventListener(type, release);
  slab.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) press(0.5); });
  slab.addEventListener('keyup', release);
  slab.addEventListener('contextmenu', (e) => e.preventDefault());
}
