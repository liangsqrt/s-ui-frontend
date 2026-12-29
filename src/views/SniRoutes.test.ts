import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { i18n } from '@/locales'
import HttpUtils, { type Msg } from '@/plugins/httputil'
import { push } from 'notivue'
import type { SniApplyResult, SniRoute, SniSettings, SniStatus } from '@/types/sni'
import SniRoutes from './SniRoutes.vue'

// Every request goes through get and post; none may leave the test. The
// real HttpUtils toasts failures itself, so only the page's own toasts
// are observable here.
vi.mock('@/plugins/httputil', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('notivue', () => ({ push: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }))

const route: SniRoute = { id: 7, enable: true, serverName: 'www.bing.com', target: '127.0.0.1:35004', remark: '' }
const settings: SniSettings = { enabled: true, listenPort: 443, defaultTarget: '', proxyProtocol: false }
const status: SniStatus = {
  available: true, unavailableReason: '', running: true, pid: 1234, startedAt: 1, lastReloadAt: 2,
  lastExitError: '', lastOutput: [], enabled: true, listenPort: 443, lastAppliedAt: 2,
}
const applied = { applied: true, warnings: [] as string[], nginxError: '' }

const ok = <T>(obj: T): Msg<T> => ({ success: true, msg: '', obj })

// A POST whose answer the test holds back, to keep a write in flight.
const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(r => { resolve = r })
  return { promise, resolve }
}

const open = async (s: SniStatus = status, config = '') => {
  vi.mocked(HttpUtils.get).mockReset().mockImplementation(async (url: string) => {
    if (url == 'api/sni/routes') return ok([route])
    if (url == 'api/sni/settings') return ok(settings)
    if (url == 'api/sni/status') return ok(s)
    if (url == 'api/sni/config') return ok({ config, warnings: [] as string[] })
    return { success: false, msg: 'unexpected ' + url, obj: null as never }
  })
  vi.mocked(HttpUtils.post).mockReset()
  vi.mocked(push.error).mockReset()
  vi.mocked(push.success).mockReset()
  vi.mocked(push.warning).mockReset()
  const page = mount(SniRoutes, { global: { plugins: [createVuetify({ components, directives }), i18n] } })
  await flushPromises()
  return page
}

type Page = Awaited<ReturnType<typeof open>>

const button = (page: Page, text: string) =>
  page.findAll('button').find(b => b.text().trim() == text)!

const statusReads = () => vi.mocked(HttpUtils.get).mock.calls.filter(c => c[0] == 'api/sni/status').length

describe('the SNI routes page', () => {
  it('lists the routes and shows the nginx status', async () => {
    const page = await open()
    expect(page.text()).toContain('www.bing.com')
    expect(page.text()).toContain('127.0.0.1:35004')
    expect(page.text()).toContain(i18n.global.t('sni.running'))
    expect(page.text()).toContain('1234')
    page.unmount()
  })

  it('reloads nginx, toasts the soft warnings and re-reads the status', async () => {
    const page = await open()
    expect(statusReads()).toBe(1)
    vi.mocked(HttpUtils.post).mockResolvedValue(ok({ ...applied, warnings: ['目标 127.0.0.1:35004 没有对应启用的入站'] }))
    await button(page, i18n.global.t('sni.reload')).trigger('click')
    await flushPromises()
    expect(HttpUtils.post).toHaveBeenCalledWith('api/sni/reload', {})
    expect(push.success).toHaveBeenCalledTimes(1)
    expect(push.warning).toHaveBeenCalledWith({ message: '目标 127.0.0.1:35004 没有对应启用的入站' })
    expect(statusReads()).toBe(2)
    page.unmount()
  })

  it('stays usable when nginx rejected the config', async () => {
    const page = await open()
    vi.mocked(HttpUtils.post).mockResolvedValue({ success: false, msg: 'nginx -t: invalid', obj: { ...applied, applied: false, nginxError: 'nginx -t: invalid' } })
    await button(page, i18n.global.t('sni.restart')).trigger('click')
    await flushPromises()
    expect(HttpUtils.post).toHaveBeenCalledWith('api/sni/restart', {})
    expect(push.success).not.toHaveBeenCalled()
    // working is cleared on failure too: the next action must not be blocked
    expect(button(page, i18n.global.t('sni.reload')).attributes('disabled')).toBeUndefined()
    page.unmount()
  })

  it("reports nginx's refusal on a row that was saved", async () => {
    const page = await open()
    // The row is committed, so success is true; nginx's message rides in the
    // object (a failed reload is the other shape: success:false, tested above).
    vi.mocked(HttpUtils.post).mockResolvedValue(ok({ ...applied, applied: false, nginxError: 'nginx -t: invalid' }))
    page.findAllComponents({ name: 'VSwitch' }).find(c => c.classes().includes('enable-switch'))!.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(HttpUtils.post).toHaveBeenCalledWith('api/sni/save', { action: 'edit', data: JSON.stringify({ ...route, enable: false }) })
    expect(push.error).toHaveBeenCalledWith({ message: 'nginx -t: invalid' })
    expect(push.success).not.toHaveBeenCalled()
    expect(statusReads()).toBe(2)
    page.unmount()
  })

  it('toggles a route by saving the whole row back', async () => {
    const page = await open()
    vi.mocked(HttpUtils.post).mockResolvedValue(ok(applied))
    const sw = page.findAllComponents({ name: 'VSwitch' }).find(c => c.classes().includes('enable-switch'))!
    sw.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(HttpUtils.post).toHaveBeenCalledWith('api/sni/save', { action: 'edit', data: JSON.stringify({ ...route, enable: false }) })
    expect(push.success).toHaveBeenCalledWith({ message: i18n.global.t('sni.applied') })
    page.unmount()
  })

  it('saves the listen settings as form fields', async () => {
    const page = await open()
    vi.mocked(HttpUtils.post).mockResolvedValue(ok(applied))
    // Vuetify renders v-expansion-panel-text lazily: the form is not in the
    // DOM until the panel is opened, exactly as for a user.
    await page.findComponent({ name: 'VExpansionPanelTitle' }).trigger('click')
    await flushPromises()
    await button(page, i18n.global.t('sni.save')).trigger('click')
    await flushPromises()
    expect(HttpUtils.post).toHaveBeenCalledWith('api/sni/settings', { enabled: 'true', listenPort: '443', defaultTarget: '', proxyProtocol: 'false' })
    page.unmount()
  })

  it('shows the rendered config even when nginx is unavailable', async () => {
    // Render() never touches nginx: this is the config an operator deploys by hand.
    const page = await open({ ...status, available: false, running: false, pid: 0, unavailableReason: 'nginx not found in PATH' }, '# hand-deployed\n')
    const view = button(page, i18n.global.t('sni.viewConfig'))
    expect(view.attributes('disabled')).toBeUndefined()
    await view.trigger('click')
    await flushPromises()
    expect(HttpUtils.get).toHaveBeenCalledWith('api/sni/config')
    // The dialog is teleported into document.body, so page.text() cannot see it.
    expect(document.body.textContent).toContain('# hand-deployed')
    page.unmount()
  })

  it('keeps every write control disabled until the last of two overlapping writes is done', async () => {
    const page = await open()
    await page.findComponent({ name: 'VExpansionPanelTitle' }).trigger('click')
    await flushPromises()
    // Two writes in flight at once: the reload's answer is held back, and the
    // row switch is flipped before it arrives.
    const first = deferred<Msg<SniApplyResult>>()
    const second = deferred<Msg<SniApplyResult>>()
    vi.mocked(HttpUtils.post).mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise)
    const controls = () => [
      button(page, i18n.global.t('sni.add')),
      button(page, i18n.global.t('sni.reload')),
      button(page, i18n.global.t('sni.restart')),
      button(page, i18n.global.t('sni.save')),
    ]
    // The row switch is re-queried every time: a re-read replaces the table rows.
    const switchInput = () => page.findAllComponents({ name: 'VSwitch' }).find(c => c.classes().includes('enable-switch'))!.get('input')
    // working is a <script setup> ref, so the setup state is the only window into
    // it; Vue's public types trim that member, hence the cast.
    const inFlight = () => (page.vm.$ as unknown as { setupState: { working: number } }).setupState.working

    await button(page, i18n.global.t('sni.reload')).trigger('click')
    await flushPromises()
    expect(HttpUtils.post).toHaveBeenCalledTimes(1)
    // (1) one write pending: the row switch is locked too, not just the buttons
    expect(switchInput().attributes('disabled')).toBeDefined()
    for (const c of controls()) expect(c.attributes('disabled')).toBeDefined()
    expect(inFlight()).toBe(1)

    page.findAllComponents({ name: 'VSwitch' }).find(c => c.classes().includes('enable-switch'))!.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(HttpUtils.post).toHaveBeenCalledTimes(2)
    expect(inFlight()).toBe(2)

    // (2) the first answer lands while the second is still in flight
    first.resolve(ok(applied))
    await flushPromises()
    expect(push.success).toHaveBeenCalledTimes(1)
    for (const c of controls()) expect(c.attributes('disabled')).toBeDefined()
    expect(switchInput().attributes('disabled')).toBeDefined()
    expect(inFlight()).toBe(1)

    // (3) the second answer lands: everything is enabled again
    second.resolve(ok(applied))
    await flushPromises()
    for (const c of controls()) expect(c.attributes('disabled')).toBeUndefined()
    expect(switchInput().attributes('disabled')).toBeUndefined()
    expect(inFlight()).toBe(0)
    page.unmount()
  })
})
