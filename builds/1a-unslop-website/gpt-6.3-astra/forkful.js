const meals = [
  { id: 'rigatoni', name: 'Rigatoni alla vodka', sides: 'Tomato cream sauce, stracciatella, fresh basil and a pinch of chili.' },
  { id: 'soba', name: 'Miso greens & soba', sides: 'Buckwheat noodles, bok choy and edamame in a ginger-miso glaze.', nutrition: '470 cal · 21g protein · 14g fat' },
  { id: 'steak', name: 'Chipotle steak', sides: 'Seared sirloin with charred corn salsa, black beans and cilantro-lime rice.', nutrition: '610 cal · 45g protein · 22g fat' },
  { id: 'salmon', name: 'Lemon dill salmon', sides: 'Roast baby potatoes, green beans and a good squeeze of lemon.' },
  { id: 'harissa', name: 'Honey-harissa chicken', sides: 'Grilled chicken, turmeric rice, roasted carrots, pickled onions and cool yogurt.', nutrition: '540 cal · 42g protein · 18g fat' },
  { id: 'gnocchi', name: 'Pesto gnocchi', sides: 'Pan-fried potato gnocchi with asparagus, peas and shaved Parmesan.' },
  { id: 'curry', name: 'Thai red curry', sides: 'Tofu, sweet peppers and Thai basil in coconut curry, with jasmine rice.' },
  { id: 'cauliflower', name: 'Roasted cauliflower', sides: 'Chickpeas, pomegranate, pickled onions and arugula with tahini dressing.' },
  { id: 'lamb', name: 'Lamb meatballs', sides: 'A slow tomato sauce, mint, lemon couscous and a spoonful of labneh.' }
]
const plans = [
  { size: 6, cents: 1199, name: 'Starter' },
  { size: 10, cents: 999, name: 'Balanced' },
  { size: 16, cents: 849, name: 'Family' }
]
const $ = selector => document.querySelector(selector)
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`
const money = cents => '$' + (cents / 100).toFixed(2)
const total = plan => plan.size * plan.cents
const firstBox = plan => Math.round(total(plan) * .6)
const dish = $('#dish')
const box = $('#box')
const list = $('#meals')
const close = `<button class="circle close" aria-label="Close" data-close>${icon('plus')}</button>`

// Round scallops on the paper discount seal.
const points = Array.from({length: 720}, (_, i) => {
  const angle = Math.PI * i / 360
  const radius = 76 + 3 * Math.cos(angle * 18)
  return [80 + Math.cos(angle) * radius, 80 + Math.sin(angle) * radius].map(n => n.toFixed(2)).join(' ')
})
$('#seal').setAttribute('d', 'M' + points.join('L') + 'Z')

function setNavigation(open) {
  $('.toggle').setAttribute('aria-expanded', open)
  $('#navigation').classList.toggle('visible', open)
}
$('.toggle').onclick = () => setNavigation(!$('#navigation').classList.contains('visible'))
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#navigation').classList.contains('visible')) {
    setNavigation(false)
    $('.toggle').focus()
  }
})

list.innerHTML = meals.map(m => `
  <article class="meal">
    <button data-dish="${m.id}">
      <img src="assets/${m.id}.webp" alt="">
      <h3>${m.name}</h3>
      <p>${m.sides}</p>
    </button>
    <button class="circle" data-add="${m.id}" aria-label="Add ${m.name} to your box">${icon('plus')}</button>
  </article>`).join('')

function move(direction) {
  const limit = list.scrollWidth - list.clientWidth
  const step = list.children[1].offsetLeft - list.children[0].offsetLeft
  let left = list.scrollLeft + direction * step
  if (direction > 0 && list.scrollLeft >= limit - 1) left = 0
  if (direction < 0 && list.scrollLeft <= 1) left = limit
  list.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}
$('.next').onclick = () => move(1)
$('.prev').onclick = () => move(-1)
$('#show-all').onclick = e => {
  const all = list.classList.toggle('all')
  e.target.setAttribute('aria-expanded', all)
  e.target.textContent = all ? 'Show fewer' : 'View all meals'
  $('.next').hidden = $('.prev').hidden = all
  list.scrollLeft = 0
  if (matchMedia('(max-width: 700px)').matches) $('#menu').scrollIntoView({behavior: 'instant'})
}

function showDish(id) {
  const m = meals.find(item => item.id === id)
  dish.innerHTML = `${close}
    <img src="assets/${m.id}.webp" alt="">
    <div class="description">
      <h2 id="dish-name">${m.name}</h2>
      <p>${m.sides}</p>
      ${m.nutrition ? `<p class="fine">${m.nutrition}</p>` : ''}
        <button class="pill" data-add="${m.id}">Add to your box ${icon('plus')}</button>
    </div>`
  dish.showModal()
}
$('#plans').innerHTML = plans.map(plan => `
  <button class="plan" data-box="${plan.size}">
    <div><b>${plan.size} meals</b><span>${money(plan.cents)} per meal</span></div>
    <div><s>${money(total(plan))}</s><b>${money(firstBox(plan))}</b><span>first box</span></div>
    <span class="circle">${icon('arrow')}</span>
  </button>`).join('')

const quantities = Object.fromEntries(meals.map(m => [m.id, 0]))
const count = () => Object.values(quantities).reduce((a,b) => a+b, 0)
let selected = plans[0]
const storageKey = 'forkful-weekly-box'
try {
  const saved = JSON.parse(localStorage.getItem(storageKey))
  if (saved) {
    selected = plans.find(p => p.size === saved.size) || selected
    for (const id in quantities) {
      const qty = saved.items?.[id]
      if (Number.isInteger(qty) && qty > 0 && count() + qty <= selected.size) quantities[id] = qty
    }
  }
} catch { /* A box can still be built when browser storage is unavailable. */ }
$('#count').textContent = count()

function save() {
  $('#count').textContent = count()
  try {
    localStorage.setItem(storageKey, JSON.stringify({size: selected.size, items: quantities}))
    return true
  } catch { return false }
}
function drawBox(review = false, message = '') {
  const n = count()
  const saved = save()
  const price = total(selected)
  const offer = firstBox(selected)
  const focused = box.querySelector(':focus')?.id
  const rows = meals.filter(m => !review || quantities[m.id]).map(m => `
    <li id="row-${m.id}">
      <img src="assets/${m.id}.webp" alt="">
      <b>${m.name}</b>
      ${review ? `<span>× ${quantities[m.id]}</span>` : `
        <div class="stepper">
          <button class="circle" id="remove-${m.id}" data-remove="${m.id}" aria-label="Remove one ${m.name}" ${!quantities[m.id] ? 'disabled' : ''}>${icon('minus')}</button>
          ${quantities[m.id]}
          <button class="circle" id="add-${m.id}" data-add="${m.id}" aria-label="Add one ${m.name}" ${n === selected.size ? 'disabled' : ''}>${icon('plus')}</button>
        </div>`}
    </li>`).join('')
  const options = plans.map(p => `
    <button id="size-${p.size}" data-size="${p.size}" aria-pressed="${selected === p}" ${n > p.size ? 'disabled' : ''}>
      <b>${p.size} meals</b><span>${money(p.cents)} each</span>
    </button>`).join('')
  const scroll = box.querySelector('ul')?.scrollTop || 0
  box.innerHTML = `
    <div class="box-head">
      ${close}
      <h2 id="box-title">${review ? 'Box summary' : 'Build your box'}</h2>
      ${review ? `<p>${selected.name} · ${n} meals per week</p>` :
        `<div class="options" role="group" aria-label="Meals per week">${options}</div>`}
      ${message ? `<p role="alert">${message}</p>` : ''}
    </div>
    <ul aria-label="Meals in your box">${rows}</ul>
    <div class="summary">
      <div><b>First box (40% off)</b> <b>${money(offer)}</b></div>
      <div>Then ${money(price)} weekly <span>Free delivery</span></div>
      ${review ? `
        <p>${saved ? 'Saved on this device.' : 'Browser storage is unavailable. Print a copy to keep your choices.'} No order has been placed.</p>
        <button class="pill" id="print">Print summary</button>
        <button class="link" id="edit">Edit your box</button>` :
        `<button class="pill" id="review" aria-live="polite" ${n !== selected.size ? 'disabled' : ''}>
          ${n === selected.size ? 'Review your box' + icon('arrow') : `Choose ${selected.size-n} more ${selected.size-n === 1 ? 'meal' : 'meals'}`}
        </button>`}
    </div>`
  if (!box.open) box.showModal()
  box.querySelector('ul').scrollTop = review ? 0 : scroll
  const focusButton = focused && document.getElementById(focused)
  if (focusButton && !focusButton.disabled) focusButton.focus({preventScroll:true})
  else if (review) $('#print').focus()
  else if (n === selected.size) $('#review').focus()
  else box.querySelector('.close').focus()
}
function openBox(size) {
  const plan = plans.find(p => p.size === Number(size))
  if (plan && count() > plan.size) {
    const extra = count() - plan.size
    drawBox(false, `Remove ${extra} ${extra === 1 ? 'meal' : 'meals'} to switch to the ${plan.size}-meal box.`)
    return
  }
  if (plan) selected = plan
  drawBox()
}

for (const dialog of [box,dish]) {
  dialog.onclick = e => {
    if (e.target !== dialog) return
    const rect = dialog.getBoundingClientRect()
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close()
  }
  dialog.onclose = () => dialog.replaceChildren()
}
document.addEventListener('click', e => {
  if (!e.target.closest('.toggle')) setNavigation(false)
  const button = e.target.closest('button')
  if (!button) return
  const data = button.dataset
  if ('close' in data) button.closest('dialog').close()
  if ('box' in data) openBox(data.box)
  if (data.dish) showDish(data.dish)
  if (data.size) openBox(data.size)
  if (data.add) {
    if (dish.open) dish.close()
    if (count() === selected.size) {
      drawBox(false, 'Your box is full. Remove a meal to make room for another dish.')
    } else {
      const fromMenu = !box.open
      quantities[data.add]++
      drawBox()
      if (fromMenu) $('#row-' + data.add).scrollIntoView({block: 'nearest', behavior: 'instant'})
    }
  }
  if (data.remove) {
    quantities[data.remove]--
    drawBox()
  }
  if (button.id === 'review') drawBox(true)
  if (button.id === 'edit') drawBox()
  if (button.id === 'print') window.print()
})
