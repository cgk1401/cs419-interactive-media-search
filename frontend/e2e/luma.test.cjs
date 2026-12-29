const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

let browser
before(async () => {
  browser = process.env.LUMA_CDP
    ? await chromium.connectOverCDP(process.env.LUMA_CDP)
    : await chromium.launch({ channel: process.env.LUMA_BROWSER || 'msedge' })
})
after(async () => browser?.close())

async function open(t, width = 1440) {
  const page = await browser.newPage({
    viewport: { width, height: 900 }, hasTouch: width < 500,
    reducedMotion: width < 500 ? 'reduce' : 'no-preference',
  })
  t.after(() => page.close())
  page.on('pageerror', error => t.diagnostic(error.message))
  page.on('requestfailed', req => {
    if (req.failure()?.errorText !== 'net::ERR_ABORTED') t.diagnostic(req.url() + ' ' + req.failure()?.errorText)
  })
  page.setDefaultTimeout(15000)
  await page.goto(process.env.LUMA_URL || 'http://127.0.0.1:5173/', { waitUntil: 'commit' })
  await page.locator('li img, main [role=alert]').first().waitFor()
  assert.equal(await page.locator('main [role=alert]').count(), 0, await page.locator('body').innerText())
  return page
}

const button = (root, name) => root.getByRole('button', { name, exact: true })
const photo = (page, id) => page.locator('li[aria-label="Photo ' + id + '"]')
const ids = page => page.locator('li img').evaluateAll(images =>
  images.map(img => Number(new URL(img.src).pathname.split('/').pop())))

async function ranked(page, action) {
  const pending = page.waitForResponse(r => r.url().endsWith('/search') && r.request().method() === 'POST')
  await action()
  const response = await pending
  assert.equal(response.status(), 200)
  const { results, offset } = await response.json()
  await page.waitForFunction(n => document.querySelectorAll('li img').length === n, offset + results.length)
  assert.deepEqual((await ids(page)).slice(offset), results.map(item => item.id))
  return response.request().postDataJSON()
}

test('keyboard navigation, focus, motion and touch targets', async t => {
  for (const width of [1440, 390]) {
    const page = await open(t, width)
    const first = page.locator('li [aria-haspopup]').first()
    if (width === 390) await first.tap()
    else {
      await page.keyboard.press('Tab')
      assert.equal(await page.locator(':focus').innerText(), 'Skip to photos')
      await page.keyboard.press('Enter')
      await page.keyboard.press('Tab')
      assert(await first.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineWidth === '3px'))
      await page.keyboard.press('Enter')
    }
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    assert.equal(await dialog.evaluate(el => getComputedStyle(el).animationName), width === 390 ? 'none' : 'show-preview')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    if (width === 1440) assert(await first.evaluate(el => el === document.activeElement))
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    assert.deepEqual(await page.locator('button:visible').evaluateAll(items =>
      items.filter(el => el.offsetWidth < 44 || el.offsetHeight < 44 || !(el.ariaLabel || el.innerText.trim()))
        .map(el => el.outerHTML)), [])
  }
})

test('gallery size persists, tips close and empty collections lead back to Explore', async t => {
  const page = await open(t)
  const tile = page.locator('li [aria-haspopup]').first()
  const compact = (await tile.boundingBox()).width
  await button(page, 'Large thumbnails').click()
  assert((await tile.boundingBox()).width > compact)
  await page.reload({ waitUntil: 'commit' })
  await tile.waitFor()
  assert.equal(await button(page, 'Large thumbnails').getAttribute('aria-pressed'), 'true')
  await button(page, 'Compact thumbnails').click()
  assert.equal((await tile.boundingBox()).width, compact)
  await button(page, 'Search tips').click()
  await page.getByRole('dialog', { name: 'Search tips' }).waitFor()
  await button(page, 'Close tips').click()
  for (const tab of ['Favorites', 'History']) {
    await button(page, tab).click()
    await button(page, 'Explore photos').click()
    await tile.waitFor()
  }
})

test('find similar, combine photos and text, zoom and restore scroll', async t => {
  const page = await open(t, 390)
  const input = page.getByRole('searchbox')
  await input.fill('a dog outdoors')
  await ranked(page, () => input.press('Enter'))
  await ranked(page, () => button(page, 'Find similar').first().tap())
  await button(page, 'Add to query').first().tap()
  await input.fill('on the beach')
  const slider = page.getByRole('slider')
  const body = await ranked(page, () => slider.press('ArrowRight'))
  assert.equal(body.image_weight, 0.51)
  assert.equal(body.reference_ids.length, 2)
  assert.equal(body.text, 'on the beach')
  assert(await slider.evaluate(el => el === document.activeElement))
  const tile = page.locator('li [aria-haspopup]').nth(14)
  await tile.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const y = await page.evaluate(() => scrollY)
  await tile.tap()
  await button(page, 'Zoom in').tap()
  await button(page, 'Next photo').tap()
  await button(page, 'Close preview').tap()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(() => scrollY), y)
})

test('negative text, feedback, undo/redo, reset, favorites and history', async t => {
  const page = await open(t)
  await page.getByRole('searchbox').fill('a blue car')
  await button(page, 'Reduce emphasis').click()
  await page.locator('#negative-text').fill('train')
  await ranked(page, () => button(page, 'Search').click())
  const original = await ids(page)
  const examples = [263594, 347544, 534673]
  const [like, ...dislikes] = examples.every(id => original.includes(id)) ? examples : original.slice(0, 3)
  await button(photo(page, like), 'Like').click()
  for (const id of dislikes) await button(photo(page, id), 'Dislike').click()
  const body = await ranked(page, () => button(page, 'Refine').click())
  assert.deepEqual(body.positive_ids, [like])
  assert.deepEqual(body.negative_ids, dislikes)
  const refined = await ids(page)
  await button(page, 'Undo').click()
  assert.deepEqual(await ids(page), original)
  await button(page, 'Redo').click()
  assert.deepEqual(await ids(page), refined)
  await button(page, 'Reset').click()
  await page.locator('li img').first().waitFor()
  assert.deepEqual(await ids(page), original)
  await button(page, 'Save to favorites').first().click()
  await page.reload({ waitUntil: 'commit' })
  await button(page, 'Favorites').click()
  assert.deepEqual(await ids(page), [original[0]])
  await button(page, 'History').click()
  await page.getByText(/1 liked .*2 disliked/).first().click()
  await page.locator('li img').first().waitFor()
  assert.deepEqual(await ids(page), refined)
})

test('a failed search can be retried and reloaded', async t => {
  const page = await open(t)
  await page.route('**/search', route => route.fulfill({ status: 503, body: 'Unavailable' }), { times: 1 })
  await button(page, 'surfing').click()
  await button(page, 'Retry photos').click()
  await page.locator('li img').first().waitFor()
  const before = await ids(page)
  await page.reload({ waitUntil: 'commit' })
  await page.locator('li img').first().waitFor()
  assert.deepEqual(await ids(page), before)
  assert.equal(await page.getByRole('searchbox').inputValue(), 'surfing')
})

test('repeat searches reuse rankings and only preview downloads originals', async t => {
  const page = await open(t)
  const searches = []
  const originals = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.pathname === '/search' && request.method() === 'POST') searches.push(request.postDataJSON())
    if (/^\/images\/\d+$/.test(url.pathname) && !url.search) originals.push(url.pathname)
  })
  await ranked(page, () => button(page, 'surfing').click())
  const first = await ids(page)
  const image = page.locator('li img').first()
  const previous = await image.elementHandle()
  await button(page, 'Search').click()
  await previous.waitForElementState('hidden')
  await image.waitFor()
  assert.deepEqual(await ids(page), first)
  assert.equal(searches.length, 1)
  assert.equal(originals.length, 0)
  await page.locator('li [aria-haspopup]').first().click()
  await button(page, 'Zoom in').waitFor()
  await page.waitForFunction(() => document.querySelector('dialog img')?.naturalWidth > 0)
  assert.deepEqual(originals, ['/images/' + first[0]])
})
