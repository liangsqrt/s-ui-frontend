<template>
  <!-- The parent's v-model reaches VDialog by attribute fallthrough: this
       component deliberately declares no modelValue prop, so the dialog is
       driven exactly like the other modals. A wrapper element around the
       dialog or inheritAttrs:false would silently stop it opening. -->
  <v-dialog
    transition="dialog-bottom-transition"
    width="600"
  >
    <v-card class="rounded-lg">
      <v-card-title>
        <v-row>
          <v-col>{{ id > 0 ? $t('sni.edit') : $t('sni.add') }}</v-col>
          <v-spacer />
          <v-col cols="auto">
            <v-icon
              :aria-label="$t('actions.close')"
              icon="mdi-close-box"
              @click="$emit('close')"
            />
          </v-col>
        </v-row>
      </v-card-title>
      <v-divider />
      <v-card-text>
        <v-form ref="form">
          <v-switch
            v-model="route.enable"
            color="success"
            inset
            hide-details
            :label="$t('enable')"
          />
          <v-text-field
            v-model="route.serverName"
            class="mt-4"
            :label="$t('sni.serverName')"
            :hint="$t('sni.serverNameHint')"
            persistent-hint
            :rules="rules.serverName"
          />
          <v-text-field
            v-model="route.target"
            :label="$t('sni.target')"
            :hint="$t('sni.targetHint')"
            persistent-hint
            :rules="rules.target"
          />
          <v-text-field
            v-model="route.remark"
            :label="$t('sni.remark')"
          />
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          color="primary"
          variant="outlined"
          @click="$emit('close')"
        >
          {{ $t('actions.close') }}
        </v-btn>
        <v-btn
          color="primary"
          :loading="saving"
          @click="submit"
        >
          {{ $t('actions.save') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">
import { i18n } from '@/locales'
import type { SniRoute } from '@/types/sni'

// Loose copies of the server's rules: labels of letters, digits and
// hyphens; an IP host (or none) and a port. The server answers with the
// precise message, these only spare a round trip.
const namePattern = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i
const targetPattern = /^(\d{1,3}\.){3}\d{1,3}:\d{1,5}$|^\[[0-9a-f:.]+\]:\d{1,5}$|^:\d{1,5}$/i

const emptyRoute = (): SniRoute => ({ id: 0, enable: true, serverName: '', target: '', remark: '' })

export default {
  props: {
    visible: { type: Boolean, required: true },
    id: { type: Number, required: true },
    data: { type: String, default: '{}' },
    saving: { type: Boolean, default: false },
  },
  emits: ['close', 'save'],
  data() {
    return {
      route: emptyRoute(),
    }
  },
  computed: {
    rules() {
      return {
        serverName: [
          (v: string) => namePattern.test(v.trim()) || i18n.global.t('sni.rules.serverName'),
        ],
        target: [
          (v: string) => targetPattern.test(v.trim()) || i18n.global.t('sni.rules.target'),
        ],
      }
    },
  },
  watch: {
    visible(v) {
      if (v) this.reset()
    },
  },
  methods: {
    reset() {
      this.route = this.id > 0 ? { ...emptyRoute(), ...JSON.parse(this.data) } : emptyRoute()
    },
    async submit() {
      const form = this.$refs.form as { validate: () => Promise<{ valid: boolean }> } | undefined
      if (form && !(await form.validate()).valid) return
      const r = this.route
      this.$emit('save', { ...r, serverName: r.serverName.trim().toLowerCase(), target: r.target.trim(), remark: r.remark.trim() })
    },
  },
}
</script>
