/**
 * Public pages that need no account and no game: landing, 404, theme, and the
 * client-side PIN check. (Unknown-PIN lookups are covered in quizrush.spec.ts.)
 */
import { expect, test } from '@playwright/test'

test.describe('public pages', () => {
  test('landing page renders with a way to join and a way to host', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/')
    await expect(page).toHaveTitle(/QuizRush/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: /join a game|I have a PIN/i }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: /sign in|start hosting/i }).first()).toBeVisible()
    expect(errors, 'no uncaught page errors').toEqual([])
  })

  test('unknown routes show the 404 page with a way back', async ({ page }) => {
    await page.goto('/this-page-does-not-exist')
    await expect(page.getByRole('heading', { name: 'This page took a wrong turn.' })).toBeVisible()
    await page.getByRole('link', { name: 'Home', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('the theme choice persists across a reload', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /Change theme/ }).click()
    await page.getByRole('menuitemradio', { name: 'Dark' }).click()
    await expect(page.getByRole('button', { name: 'Theme: dark. Change theme' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Theme: dark. Change theme' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)

    await page.getByRole('button', { name: /Change theme/ }).click()
    await page.getByRole('menuitemradio', { name: 'Light' }).click()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Theme: light. Change theme' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(false)
  })

  test('the join form rejects malformed PINs before asking the server', async ({ page }) => {
    await page.goto('/join')
    const enter = page.getByRole('button', { name: 'Enter' })
    await page.getByLabel('Game PIN').fill('AB1')
    await expect(enter).toBeDisabled()
    // I, O, 0 and 1 are never used in PINs (easy to misread on a projector).
    await page.getByLabel('Game PIN').fill('IOI0I1')
    await enter.click()
    await expect(page.getByRole('alert')).toHaveText('PINs are 6 characters — letters and numbers.')
  })
})
