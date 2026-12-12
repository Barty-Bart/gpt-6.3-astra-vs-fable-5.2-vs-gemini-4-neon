const slides = Array.from(document.querySelectorAll('.slide'));
const steps = document.querySelector('#steps');
const prev = document.querySelector('#prev');
const next = document.querySelector('#next');
const expand = document.querySelector('#expand');
const number = n => String(n).padStart(2, '0');
let index = 0;

const markers = slides.map((slide, i) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = (i + 1) + '. ' + slide.dataset.title;
  button.setAttribute('aria-label', 'Slide ' + button.title);
  button.onclick = () => go(i);
  steps.append(button);
  return button;
});

function go(n) {
  index = Math.max(0, Math.min(n, slides.length - 1));
  slides.forEach((slide, i) => {
    slide.classList.toggle('active', i === index);
    if (i === index) markers[i].setAttribute('aria-current', 'step');
    else markers[i].removeAttribute('aria-current');
  });
  prev.disabled = index === 0;
  next.disabled = index === slides.length - 1;
  document.querySelector('#now').textContent = number(index + 1);
  document.querySelector('#announcement').textContent =
    'Slide ' + (index + 1) + ' of ' + slides.length + '. ' + slides[index].dataset.title;
}
document.querySelector('#total').textContent = number(slides.length);
prev.onclick = () => go(index - 1);
next.onclick = () => go(index + 1);
go(0);

expand.hidden = !document.fullscreenEnabled;
expand.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    expand.hidden = true;
  }
};
document.addEventListener('fullscreenchange', () => {
  const active = !!document.fullscreenElement;
  expand.title = active ? 'Exit full screen (F)' : 'Full screen (F)';
  expand.setAttribute('aria-label', expand.title);
  expand.setAttribute('aria-pressed', String(active));
});

document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  switch (e.key) {
    case ' ':
      if (e.target.closest('a,button')) return;
      go(index + (e.shiftKey ? -1 : 1));
      break;
    case 'ArrowRight': case 'PageDown': go(index + 1); break;
    case 'ArrowLeft': case 'PageUp': go(index - 1); break;
    case 'Home': go(0); break;
    case 'End': go(slides.length - 1); break;
    case 'f': case 'F': if (!e.repeat && !expand.hidden) expand.click(); break;
    default: return;
  }
  e.preventDefault();
});

let start;
document.addEventListener('touchstart', e => {
  start = e.touches.length === 1 ? e.touches[0] : null;
}, {passive:true});
document.addEventListener('touchend', e => {
  if (!start || e.touches.length) return;
  const dx = e.changedTouches[0].clientX - start.clientX;
  const dy = e.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx) > Math.max(48, 1.5 * Math.abs(dy))) go(index - Math.sign(dx));
  start = null;
}, {passive:true});
