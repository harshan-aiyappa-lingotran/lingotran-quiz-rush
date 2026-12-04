/**
 * Host authentication: the route guard, wrong passwords, the reset form and
 * signing out. (Sign-up through the form is covered in quizrush.spec.ts.)
 */
import { expect, test } from '@playwright/test'
import { CAN_RUN, SKIP_REASON, createHost, deleteHosts, fillSignIn, type TestHost } from './helpers'

test.describe('host sign-in and sign-out', () => {
  test.skip(!CAN_RUN, SKIP_REASON)
  let host: TestHost
  test.beforeAll(async () => {
    host = await createHost('auth')
  })
  test.afterAll(async () => {
    await deleteHosts([host])
  })

  test('the dashboard redirects signed-out visitors to sign in, then back', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/)
    await expect(page.getByRole('heading', { name: 'Welcome back, host' })).toBeVisible()
    await fillSignIn(page, host.email, host.password)
    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test('a wrong password shows a clear error and keeps the host on the form', async ({ page }) => {
    await page.goto('/login')
    await fillSignIn(page, host.email, 'definitely-not-the-password')
    await expect(page.getByRole('alert')).toContainText(/invalid login credentials/i)
    await expect(page).toHaveURL(/\/login/)
  })

  test('the password-reset form opens and returns to sign in (no email sent)', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible()
    await page.getByRole('button', { name: 'Back to sign in' }).click()
    await expect(page.getByRole('heading', { name: 'Welcome back, host' })).toBeVisible()
  })

  test('signing out ends the session and protects the dashboard again', async ({ page }) => {
    await page.goto('/login')
    await fillSignIn(page, host.email, host.password)
    await expect(page).toHaveURL(/\/dashboard/)
    await page.getByRole('button', { name: 'Sign out' }).click()
    // The home page offers "Host sign in" once the sign-out has finished.
    await expect(page.getByRole('link', { name: 'Host sign in' })).toBeVisible()
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login\?next=/)
    await expect(page.getByRole('heading', { name: 'Welcome back, host' })).toBeVisible()
  })

  test('signing out lands on the home page', async ({ page }) => {
    await page.goto('/login')
    await fillSignIn(page, host.email, host.password)
    await expect(page).toHaveURL(/\/dashboard/)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/$/)
  })
})
