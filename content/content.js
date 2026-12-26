/*
 * Restyles the running Bluesky web app. React owns the DOM, so nothing here
 * moves or removes its nodes: we only change attributes and text, and redo the
 * change whenever React writes its own value back.
 */
;(() => {
  const {paths, icons, dict, patterns} = globalThis.BLUE_BIRD_DATA
  const html = document.documentElement

  /* ---------- colors ---------- */

  /* Bluesky hex -> Twitter hex, per theme. Unlisted colors are left alone. */
  const ACCENT = {
    F5F9FF: 'F7FBFE', E5F0FF: 'E8F5FD', CCE1FF: 'D2EBFC', A8CCFF: 'A5D7F9',
    '75AFFF': '8ECDF8', '4291FF': '4EB0F3', '006AFF': '1D9BF0',
    '0059D6': '1A8CD8', '0048AD': '1670B0', '00398A': '125A8C',
    '002861': '0E4465', '001E47': '0A3049', '001533': '071F30',
    EC4899: 'F91880', '09B35E': '00BA7C', '04904A': '00A36D',
    E91646: 'F4212E', CA123D: 'DC1E29',
  }
  const LIGHT = {
    ...ACCENT,
    F9FAFB: 'F7F9F9', EFF2F6: 'EFF3F4', DCE2EA: 'EFF3F4', C0CAD8: 'CFD9DE',
    A5B2C5: 'B9CAD3', '8798B0': '829AAB', '667B99': '536471',
    526580: '536471', 405168: '536471', '313F54': '333639',
    '232E3E': '272C30', '19222E': '1D1F23', 111822: '0F1419',
    '000000': '0F1419',
  }
  const DARK = {
    ...ACCENT,
    111822: '16181C', '19222E': '1D1F23', '232E3E': '2F3336',
    '313F54': '333639', 405168: '3E4144', 526580: '536471',
    '667B99': '71767B', '8798B0': '8B98A5', A5B2C5: '71767B',
    C0CAD8: 'B9BEC2', DCE2EA: 'D6D9DB', EFF2F6: 'E7E9EA', F9FAFB: 'F7F9F9',
  }
  const DIM = {
    ...ACCENT,
    '0F73FF': '1D9BF0', '0661E0': '1A8CD8', '4D97FF': '4EB0F3',
    EBF3FF: 'E8F5FD', D6E7FF: 'D2EBFC', '122949': '0A3049',
    EB2452: 'F4212E', '0AC266': '00BA7C',
    '151D28': '15202B', '1C2736': '1E2732', '222E3F': '22303C',
    '2C3A4E': '38444D', 394960: '425364', '485B75': '4C5F70',
    '586C89': '5C6E7E', '6F839F': '8B98A5', '8D9DB4': '8B98A5',
    ABB8C9: '8B98A5', C3CDDA: 'C4CDD4', E2E7EE: 'F7F9F9',
  }
  const KNOWN = new Set(
    [LIGHT, DARK, DIM].flatMap(theme => Object.keys(theme)),
  )

  const triple = hex => hex.match(/../g).map(h => parseInt(h, 16)).join(' ')
  const vars = theme =>
    Object.entries(theme)
      .map(([from, to]) => `--bb-${from}:${triple(to)};`)
      .join('')

  /* SVG colors are attributes, which plain CSS can match and override. */
  const svgRules = [...KNOWN]
    .flatMap(hex =>
      ['fill', 'stroke', 'stop-color'].map(
        prop =>
          `[${prop}="#${hex}" i]{${prop}:rgb(var(--bb-${hex},${triple(hex)}))}`,
      ),
    )
    .join('')

  const style = document.createElement('style')
  style.id = 'blue-bird-colors'
  style.textContent =
    `:root{${vars(LIGHT)}}html.theme--dark{${vars(DARK)}}` +
    `html.theme--dim{${vars(DIM)}}${svgRules}`
  html.appendChild(style)

  const COLOR =
    /#([0-9a-f]{6})\b|rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/gi

  function recolor(value) {
    return value.replace(COLOR, (match, hex, r, g, b, alpha = '1') => {
      const key = (
        hex ??
        [r, g, b].map(n => Number(n).toString(16).padStart(2, '0')).join('')
      ).toUpperCase()
      if (!KNOWN.has(key)) return match
      return `rgb(var(--bb-${key}, ${triple(key)}) / ${alpha})`
    })
  }

  function recolorDeclarations(decl) {
    for (let i = 0; i < decl.length; i++) {
      const prop = decl[i]
      const value = decl.getPropertyValue(prop)
      if (!value.includes('rgb') && !value.includes('#')) continue
      if (value.includes('var(--bb-')) continue
      const next = recolor(value)
      if (next !== value) {
        decl.setProperty(prop, next, decl.getPropertyPriority(prop))
      }
    }
  }

  /* React Native Web inserts CSS rules at runtime, which mutates no node. */
  const seenRules = new WeakSet()
  /* Selectors that place something at the middle of the window. */
  const centered = new Set()
  function recolorRules(rules) {
    for (const rule of rules) {
      if (rule.cssRules?.length) recolorRules(rule.cssRules)
      if (!rule.style || seenRules.has(rule)) continue
      seenRules.add(rule)
      if (rule.style.left === '50%') centered.add(rule.selectorText)
      recolorDeclarations(rule.style)
    }
  }
  function recolorSheets() {
    for (const sheet of document.styleSheets) {
      if (sheet.ownerNode === style) continue
      try {
        recolorRules(sheet.cssRules)
      } catch {
        /* Cross-origin stylesheets can't be read. */
      }
    }
  }

  /* ---------- wording ---------- */

  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const matchers = patterns.map(([from, to]) => ({
    re: new RegExp(`^${from.split('\u0000').map(escape).join('(.+?)')}$`, 's'),
    to: to.split('\u0000'),
  }))

  function translate(text) {
    const core = text.trim()
    if (!core || core.length > 400) return text
    let next = Object.hasOwn(dict, core) ? dict[core] : undefined
    if (next === undefined && /post|ポスト|投稿/i.test(core)) {
      for (const {re, to} of matchers) {
        const found = core.match(re)
        if (!found) continue
        next = to.reduce((out, part, i) => out + found[i] + part)
        break
      }
    }
    return next === undefined ? text : text.replace(core, () => next)
  }

  /* Anything a person wrote. Its wording is theirs, so never touch it. */
  const USER_CONTENT =
    '[data-word-wrap], [contenteditable="true"], [data-testid="postText"], script, style, textarea'

  function translateText(node) {
    const parent = node.parentElement
    if (!parent || parent.closest(USER_CONTENT)) return
    let next = translate(node.data)
    /* "Saved" is too common a word to rename outside the nav link. */
    if (parent.closest('a[href="/saved"]')) {
      next = next.replace(/^Saved$/, 'Bookmarks').replace(/^保存済み$/, 'ブックマーク')
    }
    if (next !== node.data) node.data = next
  }

  const ATTRIBUTES = ['aria-label', 'placeholder', 'data-tooltip']
  function translateAttributes(el) {
    if (el.closest('[data-word-wrap]')) return
    for (const name of ATTRIBUTES) {
      const value = el.getAttribute(name)
      if (!value) continue
      const next = translate(value)
      if (next !== value) el.setAttribute(name, next)
    }
  }

  /* ---------- icons ---------- */

  function swapIcon(path) {
    const d = path.getAttribute('d')
    const applied = path.dataset.bbIcon
    if (applied && paths[applied].d === d) return
    const match = Object.hasOwn(icons, d) ? icons[d] : undefined
    if (!match) {
      /* React reused this node for an icon we don't replace. */
      if (applied) {
        delete path.dataset.bbIcon
        path.removeAttribute('style')
      }
      return
    }
    const [key, index] = match
    const icon = paths[key]
    path.removeAttribute('style')
    path.dataset.bbIcon = key
    /* Multi-path icons get the whole glyph in their first path. */
    if (index > 0) {
      path.style.display = 'none'
      return
    }
    path.setAttribute('d', icon.d)
    const color =
      path.getAttribute('fill') === 'none'
        ? path.getAttribute('stroke')
        : path.getAttribute('fill')
    if (!color) return
    const paint = recolor(color)
    if (icon.outline || icon.bold) {
      path.style.stroke = paint
      path.style.strokeWidth = String(icon.outline ?? icon.bold)
      path.style.strokeLinejoin = 'round'
      path.style.fill = icon.outline ? 'none' : paint
    } else {
      path.style.fill = paint
      path.style.stroke = 'none'
    }
    path.style.fillRule = 'nonzero'
    path.style.clipRule = 'nonzero'
    if (key === 'bird') {
      path.ownerSVGElement.setAttribute('viewBox', '0 0 24 24')
      path.style.fill = 'rgb(29 155 240)'
    }
  }

  /* ---------- page chrome ---------- */

  const BIRD_URL = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#1d9bf0" d="${paths.bird.d}"/></svg>`,
  )}`

  function updateHead() {
    const title = document.title
    const next = title.replace(
      /^(.*?) — Bluesky$/,
      (_, page) => `${translate(page)} / Twitter`,
    )
    if (next !== title) document.title = next === 'Bluesky' ? 'Twitter' : next
    for (const link of document.querySelectorAll('link[rel*="icon"]')) {
      if (link.getAttribute('href') !== BIRD_URL) link.href = BIRD_URL
    }
  }

  const tag = (el, name) => {
    if (el && el.dataset.bb !== name) el.dataset.bb = name
  }

  function tagLayout() {
    for (const nav of document.querySelectorAll('[role="navigation"]')) {
      if (!nav.querySelector(':scope > a[href="/settings"]')) continue
      tag(nav, 'leftnav')
      tag(nav.firstElementChild, 'account')
      const compose = nav.querySelector('[data-bb-icon="compose"]')
      tag(compose?.closest('button'), 'compose')
      if (!nav.querySelector(':scope > .bb-logo')) addLogo(nav)
      if (!nav.querySelector(':scope > .bb-more')) addMore(nav)
    }
    tagHeaderLogo()
    tagTabs()
    addToolbar()
    moveTweetMenus()
    const terms = document.querySelector(
      'a[href="https://bsky.social/about/support/tos"]',
    )
    let side = terms?.parentElement
    while (side && side !== document.body) {
      if (getComputedStyle(side).position === 'fixed') break
      side = side.parentElement
    }
    if (side && side !== document.body) {
      tag(side, 'sidebar')
      for (const child of side.children) {
        const input = child.querySelector('input')
        if (input) tag(input.parentElement, 'search')
        else if (child.querySelector('a[href="/feeds"]')) tag(child, 'feeds')
        else if (parseFloat(getComputedStyle(child).borderTopWidth) > 0) {
          tag(child, 'card')
          renameTrending(child)
        }
      }
    }
  }

  /*
   * The logo is our one added node. It sits first in the DOM order used by CSS
   * `order`, but is appended last so React's own children keep their indexes.
   */
  function addLogo(nav) {
    const link = document.createElement('a')
    link.className = 'bb-logo'
    link.href = '/'
    link.setAttribute('aria-label', 'Twitter')
    link.innerHTML = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path/></svg>`
    link.querySelector('path').setAttribute('d', paths.bird.d)
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return
      const home = nav.querySelector(':scope > a[href="/"]:not(.bb-logo)')
      if (!home) return
      event.preventDefault()
      home.click()
    })
    nav.appendChild(link)
  }

  /* The row above the home tabs: a spacer, the bird and a feeds link. */
  function tagHeaderLogo() {
    for (const path of document.querySelectorAll(
      '#root path[data-bb-icon="bird"]',
    )) {
      const row = path.ownerSVGElement.parentElement?.parentElement
      /* Exactly that row, so a larger container is never hidden. */
      if (row?.querySelector(':scope > a[href="/feeds"]')) tag(row, 'homerow')
    }
  }

  function renameTrending(card) {
    const title = card.querySelector(':scope > div:first-child > div[dir]')
    const next = {Trending: 'What’s happening', トレンド: 'いまどうしてる？'}[
      title?.textContent
    ]
    if (next) title.textContent = next
  }

  const svgIcon = (d, size = 20) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`

  /* Bold the selected tab, and offer "+" for more feeds. */
  function tagTabs() {
    const list = document.querySelector('[data-testid="homeScreenFeedTabs"]')
    if (!list) return
    for (const tab of list.querySelectorAll('[role="tab"]')) {
      const bar = tab.querySelector('div[dir] > div')
      if (!bar) continue
      const color = getComputedStyle(bar).backgroundColor
      tag(tab, color === 'rgba(0, 0, 0, 0)' ? 'tab' : 'tab-on')
    }
    if (list.querySelector(':scope > .bb-add-feed')) return
    const add = document.createElement('button')
    add.type = 'button'
    add.className = 'bb-add-feed'
    add.setAttribute('aria-label', 'Feeds')
    add.innerHTML = svgIcon('M11 11V4h2v7h7v2h-7v7h-2v-7H4v-2h7z')
    add.addEventListener('click', () =>
      document.querySelector('[data-bb="leftnav"] > a[href="/feeds"]')?.click(),
    )
    list.appendChild(add)
  }

  /*
   * Twitter's composer toolbar. Clicks bubble up to Bluesky's box, which opens
   * the composer; the picture button uses Bluesky's own file picker.
   */
  function addToolbar() {
    const icon = document.querySelector('#root path[data-bb-icon="photo"]')
    const original = icon?.closest('button')
    const prompt = original?.parentElement.closest('[aria-label]:not(button)')
    if (!prompt || prompt.querySelector('.bb-toolbar')) return
    tag(prompt, 'prompt')
    tag(original, 'prompt-image')
    const bar = document.createElement('div')
    bar.className = 'bb-toolbar'
    for (const key of ['photo', 'gif', 'emoji']) {
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('aria-label', key)
      button.innerHTML = svgIcon(paths[key].d)
      if (key === 'photo') {
        button.addEventListener('click', event => {
          event.stopPropagation()
          original.click()
        })
      }
      bar.appendChild(button)
    }
    const tweet = document.createElement('button')
    tweet.type = 'button'
    tweet.className = 'bb-tweet'
    tweet.textContent = html.lang === 'ja' ? 'ツイートする' : 'Tweet'
    bar.appendChild(tweet)
    prompt.appendChild(bar)
  }

  /*
   * Twitter has "..." beside the name, not in the action row. It is moved only
   * visually, so React's tree and the menu's anchoring stay intact.
   */
  function moveTweetMenus() {
    for (const item of document.querySelectorAll(
      '[data-testid^="feedItem-by"]',
    )) {
      const button = item.querySelector('[data-testid="postDropdownBtn"]')
      const time = item.querySelector('a[href*="/post/"][dir]')
      const box = button?.parentElement
      if (!box || !time) continue
      const applied = parseFloat(box.style.translate.split(' ')[1]) || 0
      const offset =
        box.getBoundingClientRect().top - applied -
        time.getBoundingClientRect().top + 5
      const value = `0px ${-Math.round(offset)}px`
      if (box.style.translate !== value) box.style.translate = value
      /* Close the gap it leaves at the right end of the action row. */
      for (let el = box.previousElementSibling; el; ) {
        if (el.style.translate !== '36px') el.style.translate = '36px'
        el = el.previousElementSibling
      }
    }
  }

  /*
   * Keeps both sidebars full size for as long as they fit: first the column
   * slides left into spare space, then the right sidebar narrows.
   */
  function fitColumns() {
    const nav = document.querySelector('[data-bb="leftnav"]')
    const side = document.querySelector('[data-bb="sidebar"]')
    let shift = 0
    let width = 380
    if (nav && side) {
      const margin = html.clientWidth / 2 - 301
      const rail = nav.offsetWidth
      shift = Math.max(0, Math.min(width - margin, margin - rail))
      width = Math.min(width, margin + shift)
    }
    const values = {
      '--bb-shift': `${Math.round(shift)}px`,
      '--bb-side': `${Math.floor(width)}px`,
    }
    for (const [name, value] of Object.entries(values)) {
      if (html.style.getPropertyValue(name) !== value) {
        html.style.setProperty(name, value)
      }
    }
    /* Fixed elements ignore the page's padding, so move each one. */
    /* An inline `left: 50%` can be serialized inside `inset`, so read it. */
    const rules = [...centered].join(',')
    for (const el of document.querySelectorAll(
      ['[style*="50%"]', ...centered].join(','),
    )) {
      if (el.style.left !== '50%' && !(rules && el.matches(rules))) continue
      if (getComputedStyle(el).position !== 'fixed') continue
      const value = shift ? `${-Math.round(shift)}px` : ''
      if (el.style.translate !== value) el.style.translate = value
    }
  }

  /* ---------- "More" menu ---------- */

  /* Links that stay in the DOM, hidden by CSS, and are offered under More. */
  const MORE_LINKS = [
    '/saved',
    '/lists',
    '/feeds',
    '/atmosphere',
    '/settings',
  ]
  let menu = null

  function closeMenu() {
    menu?.remove()
    menu = null
  }

  function openMenu(nav, button) {
    menu = document.createElement('div')
    menu.className = 'bb-menu'
    for (const href of MORE_LINKS) {
      const original = nav.querySelector(`:scope > a[href="${href}"]`)
      if (!original) continue
      const item = original.cloneNode(true)
      item.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return
        event.preventDefault()
        closeMenu()
        original.click()
      })
      menu.appendChild(item)
    }
    document.body.appendChild(menu)
    /* Open upwards from the button, as far as the window allows. */
    const rect = button.getBoundingClientRect()
    const top = Math.min(
      rect.bottom - menu.offsetHeight,
      innerHeight - menu.offsetHeight - 8,
    )
    menu.style.top = `${Math.max(8, top)}px`
    menu.style.left = `${Math.max(8, rect.left)}px`
  }

  function addMore(nav) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'bb-more'
    const label = /[\u3040-\u30ff]/.test(
      nav.querySelector(':scope > a[href="/"]:not(.bb-logo)')?.textContent,
    )
      ? 'もっと見る'
      : 'More'
    button.setAttribute('aria-label', label)
    button.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor"/></svg><span></span>`
    button.querySelector('path').setAttribute('d', paths.more.d)
    button.querySelector('span').textContent = label
    button.addEventListener('click', () =>
      menu ? closeMenu() : openMenu(nav, button),
    )
    nav.appendChild(button)
  }

  addEventListener(
    'pointerdown',
    event => {
      if (menu && !event.target.closest?.('.bb-menu, .bb-more')) closeMenu()
    },
    true,
  )
  addEventListener('keydown', event => event.key === 'Escape' && closeMenu())
  addEventListener('popstate', closeMenu)
  addEventListener('resize', closeMenu)

  /* ---------- observe ---------- */

  function visitElement(el) {
    if (el === style) return
    if (el.tagName === 'path') swapIcon(el)
    if (el.style?.length) recolorDeclarations(el.style)
    translateAttributes(el)
  }

  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) return translateText(node)
    if (node.nodeType !== Node.ELEMENT_NODE) return
    visitElement(node)
    const walker = document.createTreeWalker(
      node,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    )
    while (walker.nextNode()) {
      const child = walker.currentNode
      if (child.nodeType === Node.TEXT_NODE) translateText(child)
      else visitElement(child)
    }
  }

  let queued = false
  function schedule() {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      recolorSheets()
      tagLayout()
      fitColumns()
      updateHead()
    })
  }

  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(visit)
      else if (record.type === 'characterData') translateText(record.target)
      else if (record.attributeName === 'd') swapIcon(record.target)
      else if (record.attributeName === 'style') {
        recolorDeclarations(record.target.style)
      } else if (
        record.attributeName === 'fill' ||
        record.attributeName === 'stroke'
      ) {
        /* Same icon, new color (e.g. hover, liked): repaint our override. */
        const path = record.target
        const key = path.dataset?.bbIcon
        if (!key) continue
        delete path.dataset.bbIcon
        const original = Object.keys(icons).find(d => icons[d][0] === key)
        path.setAttribute('d', original)
        swapIcon(path)
      } else translateAttributes(record.target)
    }
    schedule()
  }).observe(html, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['style', 'd', 'fill', 'stroke', 'class', ...ATTRIBUTES],
  })

  visit(html)
  schedule()
  addEventListener('resize', schedule)
})()
