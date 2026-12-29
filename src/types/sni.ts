// One row of api/sni/routes, mirroring the backend's model.SniRoute.
export interface SniRoute {
  id: number
  enable: boolean
  serverName: string
  target: string
  remark: string
  createdAt?: string
  updatedAt?: string
}

// api/sni/settings, mirroring service.SniSettings.
export interface SniSettings {
  enabled: boolean
  listenPort: number
  defaultTarget: string
  proxyProtocol: boolean
}

// api/sni/status: the nginx process (nginx.Status) plus the panel's own
// fields (service.SniStatus). Times are unix seconds, 0 for never.
export interface SniStatus {
  available: boolean
  unavailableReason: string
  running: boolean
  pid: number
  startedAt: number
  lastReloadAt: number
  lastExitError: string
  lastOutput: string[]
  enabled: boolean
  listenPort: number
  lastAppliedAt: number
}

// What every write returns (service.ApplyResult): whether nginx took the
// new config, the soft validation warnings, and the nginx error when not.
export interface SniApplyResult {
  applied: boolean
  warnings: string[]
  nginxError: string
}
