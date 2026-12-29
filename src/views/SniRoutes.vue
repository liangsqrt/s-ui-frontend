<template>
  <SniRouteVue
    :id="modal.id"
    v-model="modal.visible"
    :visible="modal.visible"
    :saving="busy"
    :data="modal.data"
    @close="closeModal"
    @save="saveModal"
  />
  <v-row class="ml-1">
    <v-col
      cols="12"
      sm="8"
    >
      <div class="text-h5">
        {{ $t('sni.title') }}
      </div>
      <div class="text-body-2 text-medium-emphasis">
        {{ $t('sni.desc') }}
      </div>
    </v-col>
    <v-col
      cols="12"
      sm="4"
      class="text-sm-right"
    >
      <v-chip
        v-if="!status.available"
        color="warning"
        variant="outlined"
        size="small"
        prepend-icon="mdi-alert"
      >
        {{ $t('sni.unavailable') }}
      </v-chip>
      <v-chip
        v-else-if="status.running"
        color="success"
        variant="outlined"
        size="small"
        prepend-icon="mdi-play"
      >
        {{ $t('sni.running') }}<template v-if="status.pid">
          · {{ $t('sni.pid') }} {{ status.pid }}
        </template>
      </v-chip>
      <v-chip
        v-else-if="status.lastExitError"
        color="error"
        variant="outlined"
        size="small"
        prepend-icon="mdi-alert-circle"
      >
        {{ $t('sni.exited') }}
      </v-chip>
      <v-chip
        v-else
        variant="outlined"
        size="small"
        prepend-icon="mdi-stop"
      >
        {{ $t('sni.stopped') }}
      </v-chip>
    </v-col>
  </v-row>
  <v-alert
    v-if="!status.available && status.unavailableReason"
    type="warning"
    variant="outlined"
    density="compact"
    class="ml-2 mr-2"
  >
    {{ $t('sni.unavailableHint') }} ({{ status.unavailableReason }})
  </v-alert>
  <v-row class="ml-1">
    <v-btn
      color="primary"
      :disabled="busy"
      @click="showModal(0)"
    >
      {{ $t('sni.add') }}
    </v-btn>
    <v-btn
      class="ml-2"
      variant="outlined"
      :disabled="busy || !status.available"
      @click="reload"
    >
      {{ $t('sni.reload') }}
    </v-btn>
    <v-btn
      class="ml-2"
      variant="outlined"
      :disabled="busy || !status.available"
      @click="restart"
    >
      {{ $t('sni.restart') }}
    </v-btn>
    <v-btn
      class="ml-2"
      variant="text"
      @click="viewConfig"
    >
      {{ $t('sni.viewConfig') }}
    </v-btn>
    <v-btn
      class="ml-2"
      variant="text"
      :disabled="!status.available"
      @click="showLogs = true"
    >
      {{ $t('sni.viewLogs') }}
    </v-btn>
  </v-row>
  <v-expansion-panels class="ma-2">
    <v-expansion-panel value="settings">
      <v-expansion-panel-title>{{ $t('sni.settings') }}</v-expansion-panel-title>
      <v-expansion-panel-text>
        <v-row>
          <v-col
            cols="12"
            sm="6"
            md="3"
          >
            <v-switch
              v-model="settings.enabled"
              color="primary"
              inset
              :label="$t('sni.enable')"
              :hint="$t('sni.enableHint')"
              persistent-hint
            />
          </v-col>
          <v-col
            cols="12"
            sm="6"
            md="3"
          >
            <v-text-field
              v-model.number="settings.listenPort"
              type="number"
              :label="$t('sni.listenPort')"
              hide-details
            />
          </v-col>
          <v-col
            cols="12"
            sm="6"
            md="3"
          >
            <v-text-field
              v-model="settings.defaultTarget"
              :label="$t('sni.defaultTarget')"
              :hint="$t('sni.defaultTargetHint')"
              persistent-hint
              placeholder="127.0.0.1:9443"
            />
          </v-col>
          <v-col
            cols="12"
            sm="6"
            md="3"
          >
            <v-switch
              v-model="settings.proxyProtocol"
              color="primary"
              inset
              :label="$t('sni.proxyProtocol')"
              :hint="$t('sni.proxyProtocolHint')"
              persistent-hint
            />
          </v-col>
        </v-row>
        <v-row>
          <v-col>
            <v-btn
              color="primary"
              variant="outlined"
              :disabled="busy"
              @click="saveSettings"
            >
              {{ $t('sni.save') }}
            </v-btn>
          </v-col>
        </v-row>
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
  <v-data-table
    :headers="headers"
    :items="routes"
    :loading="loading"
    :no-data-text="$t('noData')"
    item-value="id"
    density="compact"
    hide-default-footer
    items-per-page="-1"
    class="elevation-3 rounded ma-2"
  >
    <template #item.enable="{ item }">
      <v-switch
        class="enable-switch"
        :model-value="item.enable"
        :disabled="busy"
        color="success"
        density="compact"
        hide-details
        :aria-label="$t('enable')"
        @update:model-value="(val:any) => toggleEnable(item, !!val)"
      />
    </template>
    <template #item.actions="{ item }">
      <v-btn
        :aria-label="$t('actions.edit')"
        icon="mdi-pencil"
        size="small"
        variant="text"
        @click="showModal(item.id)"
      >
        <v-icon />
        <v-tooltip
          activator="parent"
          location="top"
          :text="$t('sni.edit')"
        />
      </v-btn>
      <v-menu
        v-model="delOverlay[item.id]"
        :close-on-content-click="false"
        location="top"
      >
        <template #activator="{ props }">
          <v-btn
            v-bind="props"
            :aria-label="$t('actions.del')"
            icon="mdi-delete"
            size="small"
            variant="text"
            color="warning"
          />
        </template>
        <v-card
          :title="$t('sni.deleteConfirm')"
          max-width="400"
          rounded="lg"
        >
          <v-card-text>{{ item.serverName }} → {{ item.target }}</v-card-text>
          <v-card-actions>
            <v-btn
              color="error"
              variant="outlined"
              @click="delRoute(item.id)"
            >
              {{ $t('yes') }}
            </v-btn>
            <v-btn
              color="success"
              variant="outlined"
              @click="delOverlay[item.id] = false"
            >
              {{ $t('no') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-menu>
    </template>
  </v-data-table>
  <v-dialog
    v-model="showConfig"
    width="800"
  >
    <v-card class="rounded-lg">
      <v-card-title>
        <v-row>
          <v-col>{{ $t('sni.config') }}</v-col>
          <v-spacer />
          <v-col cols="auto">
            <v-icon
              :aria-label="$t('actions.close')"
              icon="mdi-close-box"
              @click="showConfig = false"
            />
          </v-col>
        </v-row>
      </v-card-title>
      <v-divider />
      <v-card-text>
        <div
          v-for="(w, i) in configWarnings"
          :key="i"
          class="text-warning"
        >
          {{ w }}
        </div>
        <pre class="sni-conf">{{ configText }}</pre>
      </v-card-text>
    </v-card>
  </v-dialog>
  <v-dialog
    v-model="showLogs"
    width="800"
  >
    <v-card class="rounded-lg">
      <v-card-title>
        <v-row>
          <v-col>{{ $t('sni.logs') }}</v-col>
          <v-spacer />
          <v-col cols="auto">
            <v-icon
              :aria-label="$t('actions.close')"
              icon="mdi-close-box"
              @click="showLogs = false"
            />
          </v-col>
        </v-row>
      </v-card-title>
      <v-divider />
      <v-card-text>
        <div
          v-if="status.lastExitError"
          class="text-error"
        >
          {{ status.lastExitError }}
        </div>
        <pre class="sni-conf">{{ status.lastOutput?.join('\n') || $t('noData') }}</pre>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { i18n } from '@/locales'
import HttpUtils, { type Msg } from '@/plugins/httputil'
import { push } from 'notivue'
import SniRouteVue from '@/layouts/modals/SniRoute.vue'
import type { SniApplyResult, SniRoute, SniSettings, SniStatus } from '@/types/sni'

const routes = ref<SniRoute[]>([])
const settings = ref<SniSettings>({ enabled: true, listenPort: 443, defaultTarget: '', proxyProtocol: false })
const status = ref<SniStatus>({
  available: false, unavailableReason: '', running: false, pid: 0, startedAt: 0, lastReloadAt: 0,
  lastExitError: '', lastOutput: [], enabled: false, listenPort: 0, lastAppliedAt: 0,
})
const loading = ref(false)
// The number of writes in flight. Overlapping writes (a toggle while a save is
// still posting) are serialized server-side; counting them keeps every control
// that writes locked until the LAST answer is back, not the first. The template
// binds busy: Vuetify's disabled/loading props are typed Boolean.
const working = ref(0)
const busy = computed(() => working.value > 0)
const showConfig = ref(false)
const showLogs = ref(false)
const configText = ref('')
const configWarnings = ref<string[]>([])
const delOverlay = ref<Record<number, boolean>>({})

// The header chip is the operator's answer to "did it take?", so the status
// is polled; it is one cheap read. Overlap is safe because the API layer
// (plugins/api.ts) cancels an older in-flight GET with the same key when a
// new one goes out, so a slow poll is replaced by the next tick and a poll
// in flight when afterWrite re-reads is replaced by that re-read.
let pollTimer: ReturnType<typeof setInterval> | undefined

const headers = computed(() => [
  { title: i18n.global.t('enable'), key: 'enable' },
  { title: i18n.global.t('sni.serverName'), key: 'serverName' },
  { title: i18n.global.t('sni.target'), key: 'target' },
  { title: i18n.global.t('sni.remark'), key: 'remark' },
  { title: i18n.global.t('actions.action'), key: 'actions', sortable: false },
])

const loadRoutes = async () => {
  const msg = await HttpUtils.get<SniRoute[]>('api/sni/routes')
  if (msg.success) routes.value = msg.obj ?? []
}

const loadSettings = async () => {
  const msg = await HttpUtils.get<SniSettings>('api/sni/settings')
  if (msg.success && msg.obj) settings.value = msg.obj
}

const loadStatus = async () => {
  const msg = await HttpUtils.get<SniStatus>('api/sni/status')
  if (msg.success && msg.obj) status.value = msg.obj
}

// Every write ends here. Two shapes of answer:
// - reload/restart failing comes back success:false with nginx's message in
//   msg -- HttpUtils has already toasted it.
// - a saved row the nginx refused comes back success:true with nginxError in
//   the object: the save happened, so the table re-reads, and nginx's message
//   is shown instead of "applied".
// Then the soft warnings, and a re-read, so the table and the header always
// show what is actually applied.
const afterWrite = async (msg: Msg<SniApplyResult>) => {
  if (msg.success) {
    if (msg.obj?.nginxError) push.error({ message: msg.obj.nginxError })
    else push.success({ message: i18n.global.t('sni.applied') })
  }
  for (const w of msg.obj?.warnings ?? []) push.warning({ message: w })
  await Promise.all([loadRoutes(), loadStatus()])
}

// Every write goes through here, so each one ends in afterWrite exactly once;
// the finally is what keeps the counter from sticking if a post ever throws.
const write = async (url: string, data: object): Promise<Msg<SniApplyResult>> => {
  working.value++
  try {
    const msg = await HttpUtils.post<SniApplyResult>(url, data)
    await afterWrite(msg)
    return msg
  } finally {
    working.value = Math.max(0, working.value - 1)
  }
}

const save = async (action: string, payload: unknown) => {
  const msg = await write('api/sni/save', { action, data: JSON.stringify(payload) })
  return msg.success
}

const modal = ref({ visible: false, id: 0, data: '{}' })

const showModal = (id: number) => {
  modal.value.id = id
  modal.value.data = id == 0 ? '{}' : JSON.stringify(routes.value.find(r => r.id == id) ?? {})
  modal.value.visible = true
}
const closeModal = () => {
  modal.value.visible = false
}
const saveModal = async (route: SniRoute) => {
  if (await save(route.id > 0 ? 'edit' : 'new', route)) modal.value.visible = false
}

// The server patches a row from the posted one, so the toggle sends the
// whole row back with the flag flipped.
const toggleEnable = async (item: SniRoute, val: boolean) => {
  if (item.enable == val) return
  await save('edit', { ...item, enable: val })
}

const delRoute = async (id: number) => {
  delOverlay.value[id] = false
  await save('del', { id })
}

const reload = async () => {
  await write('api/sni/reload', {})
}

const restart = async () => {
  await write('api/sni/restart', {})
}

// The server reads the form the way every other handler does: FormValue,
// so everything is posted as strings.
const saveSettings = async () => {
  const s = settings.value
  await write('api/sni/settings', {
    enabled: String(s.enabled),
    listenPort: String(s.listenPort),
    defaultTarget: s.defaultTarget,
    proxyProtocol: String(s.proxyProtocol),
  })
  await loadSettings()
}

const viewConfig = async () => {
  const msg = await HttpUtils.get<{ config: string; warnings: string[] }>('api/sni/config')
  if (!msg.success || !msg.obj) return
  configText.value = msg.obj.config
  configWarnings.value = msg.obj.warnings ?? []
  showConfig.value = true
}

onMounted(() => {
  loading.value = true
  void Promise.all([loadRoutes(), loadSettings(), loadStatus()]).then(() => { loading.value = false })
  pollTimer = setInterval(() => void loadStatus(), 10000)
})
onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<style scoped>
.sni-conf {
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
