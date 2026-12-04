/**
 * Content management: create, rename and delete a pack; add, edit and delete a
 * question with validation; duplicate a ready-made pack; host with a chosen
 * pack. (Quiz and discussion questions are authored in modes.spec.ts.)
 */
import { expect, test, type Page } from '@playwright/test'
import { CAN_RUN, PHONE, SKIP_REASON, blockNetlifyBadge, createHost, deleteHosts, leftoverRows, openAsHost, signInOnce, type TestHost } from './helpers'

async function selectPack(page: Page, title: RegExp) {
  await page.getByRole('button', { name: title }).first().click()
  await expect(page.getByRole('region', { name: title })).toBeVisible()
}

test.describe('content: packs and questions', () => {
  test.skip(!CAN_RUN, SKIP_REASON)
  let host: TestHost
  test.beforeAll(async ({ browser }) => {
    host = await createHost('content')
    await signInOnce(browser, host)
  })
  test.afterAll(async () => {
    await deleteHosts([host])
    if (host) expect(await leftoverRows([host.id])).toEqual({ sessions: 0, packs: 0 })
  })

  test('create, rename and delete a pack; add, edit and delete a question', async ({ browser }) => {
    const { context, page } = await openAsHost(browser, host)
    await page.goto('/content?mode=this-or-that')

    // --- Create a pack (with validation) ---
    await page.getByRole('button', { name: 'New pack' }).click()
    const create = page.getByRole('dialog', { name: 'Create a game pack' })
    await create.getByRole('button', { name: 'Create pack' }).click()
    await expect(create.getByText('Title needs at least 2 characters')).toBeVisible()
    await create.getByLabel('Title', { exact: true }).fill('E2E Picks')
    await create.getByLabel('Description').fill('Made by the browser tests')
    await create.getByRole('button', { name: 'Create pack' }).click()
    await expect(page.getByText('Pack created — now add some questions!')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Pack E2E Picks' }).getByRole('heading', { name: 'E2E Picks' })).toBeVisible()
    await expect(page.getByText('No questions yet')).toBeVisible()

    // --- Add a question (with validation) ---
    await page.getByRole('button', { name: 'Add question' }).first().click()
    const add = page.getByRole('dialog', { name: 'Add a question' })
    await add.getByRole('button', { name: 'Add question' }).click()
    await expect(page.getByText('Please fix the highlighted fields')).toBeVisible()
    await expect(add.getByText('Option A is required')).toBeVisible()
    await add.getByLabel('Option A', { exact: true }).fill('Tea')
    await add.getByLabel('Option B', { exact: true }).fill('tea')
    await add.getByRole('button', { name: 'Add question' }).click()
    await expect(add.getByText('Options must be different')).toBeVisible()
    await add.getByLabel('Option B', { exact: true }).fill('Coffee')
    await add.getByRole('button', { name: 'Add question' }).click()
    await expect(page.getByText('Question added')).toBeVisible()
    await expect(page.getByText(/^1 item/)).toBeVisible()

    // --- Edit it ---
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const edit = page.getByRole('dialog', { name: 'Edit question' })
    await expect(edit.getByLabel('Option A', { exact: true })).toHaveValue('Tea')
    await edit.getByLabel('Option A', { exact: true }).fill('Green tea')
    await edit.getByRole('button', { name: 'Save question' }).click()
    await expect(page.getByText('Question saved')).toBeVisible()
    await expect(page.getByText('Green tea or Coffee?')).toBeVisible()

    // --- Delete it ---
    await page.getByRole('button', { name: 'Delete question' }).click()
    const confirmQuestion = page.getByRole('alertdialog', { name: 'Delete this question?' })
    await expect(confirmQuestion).toBeVisible()
    await confirmQuestion.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.getByText('Question deleted')).toBeVisible()
    await expect(page.getByText('No questions yet')).toBeVisible()

    // --- Rename the pack ---
    await page.getByRole('button', { name: 'Edit details' }).click()
    const details = page.getByRole('dialog', { name: 'Edit pack details' })
    await details.getByLabel('Title', { exact: true }).fill('E2E Picks Renamed')
    await details.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Pack updated')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Pack E2E Picks Renamed' }).getByRole('heading', { name: 'E2E Picks Renamed' })).toBeVisible()

    // --- Delete the pack ---
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    const confirmPack = page.getByRole('alertdialog', { name: /Delete “E2E Picks Renamed”\?/ })
    await expect(confirmPack).toBeVisible()
    await confirmPack.getByRole('button', { name: 'Delete pack' }).click()
    await expect(page.getByText('Pack deleted')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Pack E2E Picks Renamed' })).toBeHidden()
    await expect(page.getByRole('button', { name: /E2E Picks Renamed/ })).toBeHidden()
    await context.close()
  })

  test('duplicate a ready-made pack into "My packs" and edit the copy', async ({ browser }) => {
    const { context, page } = await openAsHost(browser, host)
    await page.goto('/content?mode=this-or-that')
    await selectPack(page, /Quick Picks/)
    await expect(page.getByText('Read-only · duplicate to customise')).toBeVisible()
    await page.getByRole('button', { name: 'Duplicate to edit' }).click()
    await expect(page.getByText('Copied to your packs — you can edit it now')).toBeVisible()
    const copy = page.getByRole('region', { name: /^Pack Quick Picks/ })
    await expect(copy.getByText('My pack', { exact: true })).toBeVisible()
    await expect(copy.getByRole('button', { name: 'Add question' })).toBeVisible()
    const mine = page.getByRole('region', { name: 'My packs' })
    await expect(mine.getByRole('button', { name: /Quick Picks/ })).toBeVisible()
    await context.close()
  })

  test('on a phone, the host navigates with the menu', async ({ browser }) => {
    const context = await browser.newContext({ ...PHONE, storageState: host.storageState })
    await blockNetlifyBadge(context)
    const page = await context.newPage()
    await page.goto('/dashboard')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('dialog').getByRole('link', { name: 'Content & packs' }).click()
    await expect(page).toHaveURL(/\/content/)
    await expect(page.getByRole('heading', { name: 'Content & packs' })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, 'no sideways scrolling on a phone').toBeLessThanOrEqual(1)
    await context.close()
  })

  test('"Host with this pack" opens game setup with that pack selected', async ({ browser }) => {
    const { context, page } = await openAsHost(browser, host)
    await page.goto('/content?mode=this-or-that')
    await selectPack(page, /Work Style/)
    await page.getByRole('link', { name: 'Host with this pack' }).click()
    await expect(page).toHaveURL(/\/games\/this-or-that\?pack=/)
    await expect(page.getByRole('button', { name: 'Create game & open lobby' })).toBeEnabled()
    await expect(page.getByRole('button', { name: /Work Style/ })).toHaveAttribute('aria-pressed', 'true')
    await context.close()
  })
})
