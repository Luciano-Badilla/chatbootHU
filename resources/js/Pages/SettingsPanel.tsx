import { useEffect, useMemo, useState } from "react"
import { useRef, type ReactNode } from "react"
import {
  Bot,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  ClipboardPaste,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  Globe2,
  HardDrive,
  MessageCircle,
  Loader2,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Settings,
  Upload,
  UserCheck,
  UsersRound,
  UserX,
  Waypoints,
  Wrench,
  XCircle,
} from "lucide-react"
import { Badge } from "shadcn/components/ui/badge"
import { Button } from "shadcn/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "shadcn/components/ui/card"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "shadcn/components/ui/command"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "shadcn/components/ui/dialog"
import { Input } from "shadcn/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "shadcn/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "shadcn/components/ui/select"
import { Textarea } from "shadcn/components/ui/textarea"
import { toast } from "sonner"
import { cn } from "shadcn/lib/utils"
import { AppShell, AppShellBackButton } from "../Components/AppShell"
import { HolidayCalendarDialog, type Holiday } from "../Components/HolidayCalendarDialog"

interface SettingsPanelProps {
  settings?: {
    webchat?: WebchatSettings
    whatsapp?: { default_flow_id: number | "none" | null }
    general?: {
      timezone?: string
      language?: string
    }
    chat_panel?: {
      default_channel_filter?: "all" | "whatsapp" | "webchat"
    }
    integrations?: {
      whatsapp?: {
        token?: string
        token_configured?: boolean
        waba_id?: string
        phone_number_id?: string
        webhook_verify_token?: string
        webhook_verify_token_configured?: boolean
      }
      alephoo?: {
        base_url?: string
        api_key?: string
        timeout?: string
        enabled_endpoints?: string
      }
      alephoo_v3?: {
        base_url?: string
        username?: string
        password?: string
        timeout?: string
      }
      autogestion?: {
        base_url?: string
        token?: string
        timeout?: string
      }
    }
    bot?: {
      inactivity_timeout_minutes?: string
      inactivity_timeout_message?: string
      no_operators_notice_minutes?: string
      no_operators_message?: string
    }
    operators?: {
      max_assigned_chats?: string
    }
  }
  botFlows?: Array<{
    id: number
    name: string
    is_default?: boolean
    channels?: string[]
  }>
  roles?: Array<{
    id: number
    name: string
  }>
  users?: Array<{
    id: number
    name: string
    email: string
    validated: boolean
    requests_password: boolean
    role_id: number
    role_name: string
    role_label?: string
    is_active: boolean
    deactivated_at?: string | null
    created_at?: string | null
  }>
  currentUserId?: number | null
  timezoneOptions?: Array<{
    value: string
    label: string
  }>
}

type FlowSchedule = Record<"monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday", number | null>
type WebchatSettings = { enabled: boolean; availability_mode: "always" | "schedule"; schedule_start: string; schedule_end: string; bot_available_outside_schedule: boolean; offline_message: string; title: string; subtitle: string; logo_url: string; flow_schedule: FlowSchedule; outside_schedule_flow_id: number | null; holiday_flow_id: number | null }
type SettingsSection = "general" | "integrations" | "bot" | "whatsapp" | "webchat" | "storage" | "users"

const WEEKDAYS: Array<{ key: keyof FlowSchedule; label: string }> = [
  { key: "monday", label: "Lunes" },
  { key: "tuesday", label: "Martes" },
  { key: "wednesday", label: "Miércoles" },
  { key: "thursday", label: "Jueves" },
  { key: "friday", label: "Viernes" },
  { key: "saturday", label: "Sábado" },
  { key: "sunday", label: "Domingo" },
]
const FLOW_DAY_GROUPS: Array<{ key: "weekdays" | "weekend"; label: string; daysLabel: string; days: Array<keyof FlowSchedule> }> = [
  { key: "weekdays", label: "Días hábiles", daysLabel: "Lunes a viernes", days: ["monday", "tuesday", "wednesday", "thursday", "friday"] },
  { key: "weekend", label: "Fin de semana", daysLabel: "Sábado y domingo", days: ["saturday", "sunday"] },
]
const EMPTY_FLOW_SCHEDULE: FlowSchedule = {
  monday: null, tuesday: null, wednesday: null, thursday: null,
  friday: null, saturday: null, sunday: null,
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || ""
const webchatLogoUrl = (path: string) => path.startsWith("http") ? path : `${import.meta.env.VITE_APP_URL}${path}`
const TIME_OPTIONS = Array.from({ length: 96 }, (_, index) => {
  const hours = String(Math.floor(index / 4)).padStart(2, "0")
  const minutes = String((index % 4) * 15).padStart(2, "0")
  return `${hours}:${minutes}`
})
function getErrorMessage(payload: any, fallback: string): string {
  const firstError = payload?.errors ? Object.values(payload.errors).flat()[0] : null
  return String(firstError ?? payload?.message ?? fallback)
}
async function fetchHolidays(year: number): Promise<Holiday[]> {
  const res = await fetch(`${API_BASE}/api/settings/holidays?year=${year}`, { headers: { Accept: "application/json" } })
  if (!res.ok) throw new Error("No se pudieron cargar los feriados.")
  const payload = await res.json()
  return payload.holidays ?? []
}

function SettingsGroup({
  title,
  description,
  action,
  children,
}: {
  title: string
  description: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="space-y-4 border-t border-[#dbe5ef] pt-6 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#013765]">{title}</h3>
          <p className="mt-1 text-xs text-[#013765]/65">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export default function SettingsPanel({
  settings,
  botFlows = [],
  roles = [],
  users = [],
  currentUserId = null,
  timezoneOptions = [],
}: SettingsPanelProps) {
  const initialTimezone = settings?.general?.timezone ?? "America/Argentina/Buenos_Aires"
  const initialLanguage = settings?.general?.language ?? "es"
  const initialDefaultChatChannelFilter = settings?.chat_panel?.default_channel_filter ?? "all"
  const initialWhatsappToken = settings?.integrations?.whatsapp?.token ?? ""
  const initialWhatsappWabaId = settings?.integrations?.whatsapp?.waba_id ?? ""
  const initialWhatsappPhoneNumberId = settings?.integrations?.whatsapp?.phone_number_id ?? ""
  const initialWhatsappVerifyToken = settings?.integrations?.whatsapp?.webhook_verify_token ?? ""
  const whatsappTokenConfigured = settings?.integrations?.whatsapp?.token_configured ?? false
  const whatsappVerifyTokenConfigured = settings?.integrations?.whatsapp?.webhook_verify_token_configured ?? false
  const initialAlephooBaseUrl = settings?.integrations?.alephoo?.base_url ?? ""
  const initialAlephooApiKey = settings?.integrations?.alephoo?.api_key ?? ""
  const initialAlephooTimeout = settings?.integrations?.alephoo?.timeout ?? "30"
  const initialAlephooEndpoints = settings?.integrations?.alephoo?.enabled_endpoints ?? ""
  const initialAlephooV3BaseUrl = settings?.integrations?.alephoo_v3?.base_url ?? ""
  const initialAlephooV3Username = settings?.integrations?.alephoo_v3?.username ?? ""
  const initialAlephooV3Password = settings?.integrations?.alephoo_v3?.password ?? ""
  const initialAlephooV3Timeout = settings?.integrations?.alephoo_v3?.timeout ?? "30"
  const initialAutogestionBaseUrl = settings?.integrations?.autogestion?.base_url ?? ""
  const initialAutogestionToken = settings?.integrations?.autogestion?.token ?? ""
  const initialAutogestionTimeout = settings?.integrations?.autogestion?.timeout ?? "15"
  const initialWhatsAppFlowId = settings?.whatsapp?.default_flow_id === "none"
    ? "none"
    : settings?.whatsapp?.default_flow_id
      ?? botFlows.find((flow) => flow.is_default && flow.channels?.includes("whatsapp"))?.id
      ?? botFlows.find((flow) => flow.channels?.includes("whatsapp"))?.id
      ?? "none"
  const initialInactivityTimeoutMinutes = settings?.bot?.inactivity_timeout_minutes ?? "1440"
  const initialInactivityTimeoutMessage =
    settings?.bot?.inactivity_timeout_message ??
    "La conversacion se cerro por inactividad. Si queres continuar, escribinos nuevamente y retomamos desde el inicio."
  // El servidor siempre envía estos valores (con su predeterminado); el vacío es solo un resguardo.
  const initialNoOperatorsNoticeMinutes = settings?.bot?.no_operators_notice_minutes ?? ""
  const initialNoOperatorsMessage = settings?.bot?.no_operators_message ?? ""
  const initialMaxAssignedChats = settings?.operators?.max_assigned_chats ?? "5"
  const initialWebchat = useMemo<WebchatSettings>(() => {
    const current = settings?.webchat
    return {
      enabled: true,
      availability_mode: "always",
      schedule_start: "08:00",
      schedule_end: "20:00",
      bot_available_outside_schedule: false,
      offline_message: "En este momento no estamos disponibles. Volvé a intentarlo dentro del horario de atención.",
      title: "Asistente virtual",
      subtitle: "Hospital Universitario",
      logo_url: "",
      outside_schedule_flow_id: null,
      holiday_flow_id: null,
      ...current,
      flow_schedule: { ...EMPTY_FLOW_SCHEDULE, ...(current?.flow_schedule ?? {}) },
    }
  }, [settings?.webchat])

  const [timezone, setTimezone] = useState(initialTimezone)
  const [language, setLanguage] = useState(initialLanguage)
  const [savedTimezone, setSavedTimezone] = useState(initialTimezone)
  const [savedLanguage, setSavedLanguage] = useState(initialLanguage)
  const [defaultChatChannelFilter, setDefaultChatChannelFilter] = useState(initialDefaultChatChannelFilter)
  const [savedDefaultChatChannelFilter, setSavedDefaultChatChannelFilter] = useState(initialDefaultChatChannelFilter)
  const [whatsappToken, setWhatsappToken] = useState(initialWhatsappToken)
  const [whatsappWabaId, setWhatsappWabaId] = useState(initialWhatsappWabaId)
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState(initialWhatsappPhoneNumberId)
  const [whatsappVerifyToken, setWhatsappVerifyToken] = useState(initialWhatsappVerifyToken)
  const [showWhatsappToken, setShowWhatsappToken] = useState(false)
  const [showWhatsappVerifyToken, setShowWhatsappVerifyToken] = useState(false)
  const [showApiTurnosKey, setShowApiTurnosKey] = useState(false)
  const [showAlephooPassword, setShowAlephooPassword] = useState(false)
  const [showAutogestionToken, setShowAutogestionToken] = useState(false)
  const [alephooBaseUrl, setAlephooBaseUrl] = useState(initialAlephooBaseUrl)
  const [alephooApiKey, setAlephooApiKey] = useState(initialAlephooApiKey)
  const [alephooTimeout, setAlephooTimeout] = useState(initialAlephooTimeout)
  const [alephooEndpoints, setAlephooEndpoints] = useState(initialAlephooEndpoints)
  const [alephooV3BaseUrl, setAlephooV3BaseUrl] = useState(initialAlephooV3BaseUrl)
  const [alephooV3Username, setAlephooV3Username] = useState(initialAlephooV3Username)
  const [alephooV3Password, setAlephooV3Password] = useState(initialAlephooV3Password)
  const [alephooV3Timeout, setAlephooV3Timeout] = useState(initialAlephooV3Timeout)
  const [autogestionBaseUrl, setAutogestionBaseUrl] = useState(initialAutogestionBaseUrl)
  const [autogestionToken, setAutogestionToken] = useState(initialAutogestionToken)
  const [autogestionTimeout, setAutogestionTimeout] = useState(initialAutogestionTimeout)
  const [testingAlephoo, setTestingAlephoo] = useState(false)
  const [alephooTestResult, setAlephooTestResult] = useState<any>(null)
  const [testingApiTurnos, setTestingApiTurnos] = useState(false)
  const [apiTurnosTestResult, setApiTurnosTestResult] = useState<any>(null)
  const [testingAutogestion, setTestingAutogestion] = useState(false)
  const [autogestionTestResult, setAutogestionTestResult] = useState<any>(null)
  const [integrationTestModalOpen, setIntegrationTestModalOpen] = useState(false)
  const [integrationTestLoading, setIntegrationTestLoading] = useState(false)
  const [integrationTestName, setIntegrationTestName] = useState("")
  const [integrationTestResult, setIntegrationTestResult] = useState<any>(null)
  const [visibleIntegrationResults, setVisibleIntegrationResults] = useState(0)
  const [integrationTestItems, setIntegrationTestItems] = useState<any[]>([])
  const [savedWhatsappToken, setSavedWhatsappToken] = useState(initialWhatsappToken)
  const [savedWhatsappWabaId, setSavedWhatsappWabaId] = useState(initialWhatsappWabaId)
  const [savedWhatsappPhoneNumberId, setSavedWhatsappPhoneNumberId] = useState(initialWhatsappPhoneNumberId)
  const [savedWhatsappVerifyToken, setSavedWhatsappVerifyToken] = useState(initialWhatsappVerifyToken)
  const [savedAlephooBaseUrl, setSavedAlephooBaseUrl] = useState(initialAlephooBaseUrl)
  const [savedAlephooApiKey, setSavedAlephooApiKey] = useState(initialAlephooApiKey)
  const [savedAlephooTimeout, setSavedAlephooTimeout] = useState(initialAlephooTimeout)
  const [savedAlephooEndpoints, setSavedAlephooEndpoints] = useState(initialAlephooEndpoints)
  const [savedAlephooV3, setSavedAlephooV3] = useState([initialAlephooV3BaseUrl, initialAlephooV3Username, initialAlephooV3Password, initialAlephooV3Timeout])
  const [savedAutogestion, setSavedAutogestion] = useState([initialAutogestionBaseUrl, initialAutogestionToken, initialAutogestionTimeout])
  const [whatsappFlowId, setWhatsappFlowId] = useState<number | "none" | null>(initialWhatsAppFlowId)
  const [savedWhatsappFlowId, setSavedWhatsappFlowId] = useState<number | "none" | null>(initialWhatsAppFlowId)
  const [savingWhatsappFlow, setSavingWhatsappFlow] = useState(false)
  const [whatsappFlowSaved, setWhatsappFlowSaved] = useState(false)
  const [inactivityTimeoutMinutes, setInactivityTimeoutMinutes] = useState(initialInactivityTimeoutMinutes)
  const [inactivityTimeoutMessage, setInactivityTimeoutMessage] = useState(initialInactivityTimeoutMessage)
  const [savedInactivityTimeoutMinutes, setSavedInactivityTimeoutMinutes] = useState(initialInactivityTimeoutMinutes)
  const [savedInactivityTimeoutMessage, setSavedInactivityTimeoutMessage] = useState(initialInactivityTimeoutMessage)
  const [noOperatorsNoticeMinutes, setNoOperatorsNoticeMinutes] = useState(initialNoOperatorsNoticeMinutes)
  const [noOperatorsMessage, setNoOperatorsMessage] = useState(initialNoOperatorsMessage)
  const [savedNoOperatorsNoticeMinutes, setSavedNoOperatorsNoticeMinutes] = useState(initialNoOperatorsNoticeMinutes)
  const [savedNoOperatorsMessage, setSavedNoOperatorsMessage] = useState(initialNoOperatorsMessage)
  const [maxAssignedChats, setMaxAssignedChats] = useState(initialMaxAssignedChats)
  const [savedMaxAssignedChats, setSavedMaxAssignedChats] = useState(initialMaxAssignedChats)
  const [webchat, setWebchat] = useState<WebchatSettings>(initialWebchat)
  const [showDailyWebchatFlows, setShowDailyWebchatFlows] = useState(false)
  const currentYear = new Date().getFullYear()
  const [holidayYear, setHolidayYear] = useState(currentYear)
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [holidaysLoading, setHolidaysLoading] = useState(false)
  const [holidaysBusy, setHolidaysBusy] = useState(false)
  const [holidaysOpen, setHolidaysOpen] = useState(false)
  const [webchatLogoFile, setWebchatLogoFile] = useState<File | null>(null)
  const [webchatLogoPreview, setWebchatLogoPreview] = useState("")
  const [savedWebchat, setSavedWebchat] = useState(JSON.stringify(initialWebchat))
  const [savingWebchat, setSavingWebchat] = useState(false)
  const [webchatSaved, setWebchatSaved] = useState(false)
  const [savingGeneral, setSavingGeneral] = useState(false)
  const [generalSaved, setGeneralSaved] = useState(false)
  const [savingBot, setSavingBot] = useState(false)
  const [botSaved, setBotSaved] = useState(false)
  // Reglas automáticas de almacenamiento (se guardan en /api/storage/retention).
  const [storageForm, setStorageForm] = useState({ botDays: "", purgeDays: "" })
  const [savedStorageForm, setSavedStorageForm] = useState({ botDays: "", purgeDays: "" })
  const [storageLoaded, setStorageLoaded] = useState(false)
  const [storageSaved, setStorageSaved] = useState(false)
  const [savingStorage, setSavingStorage] = useState(false)
  const hasUnsavedStorageChanges =
    storageLoaded &&
    (storageForm.botDays !== savedStorageForm.botDays || storageForm.purgeDays !== savedStorageForm.purgeDays)

  useEffect(() => {
    fetch(`${API_BASE}/api/storage/retention`, { headers: { Accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!payload?.settings) return

        const loaded = {
          botDays: payload.settings.bot_media_unused_days?.toString() ?? "",
          purgeDays: payload.settings.trash_purge_days?.toString() ?? "",
        }
        setStorageForm(loaded)
        setSavedStorageForm(loaded)
      })
      .catch(() => undefined)
      .finally(() => setStorageLoaded(true))
  }, [])
  useEffect(() => {
    let active = true
    setHolidaysLoading(true)
    fetchHolidays(holidayYear)
      .then((list) => { if (active) setHolidays(list) })
      .catch((error) => {
        if (!active) return
        setHolidays([])
        toast.error("No se pudieron cargar los feriados", { description: error instanceof Error ? error.message : undefined })
      })
      .finally(() => { if (active) setHolidaysLoading(false) })
    return () => { active = false }
  }, [holidayYear])
  const [savingIntegrations, setSavingIntegrations] = useState(false)
  const [integrationsSaved, setIntegrationsSaved] = useState(false)
  const [timezoneOpen, setTimezoneOpen] = useState(false)
  const [usersState, setUsersState] = useState(users)
  const [savingUserId, setSavingUserId] = useState<number | null>(null)
  const [userSearch, setUserSearch] = useState("")
  const [userStatusFilter, setUserStatusFilter] = useState("all")
  const [userRoleFilter, setUserRoleFilter] = useState("all")
  const [userDialogOpen, setUserDialogOpen] = useState(false)
  const [editingUserId, setEditingUserId] = useState<number | null>(null)
  const [userForm, setUserForm] = useState({ name: "", email: "", role_id: "3", password: "", password_confirmation: "" })
  const [savingUser, setSavingUser] = useState(false)
  const [passwordDialogUserId, setPasswordDialogUserId] = useState<number | null>(null)
  const [passwordForm, setPasswordForm] = useState({ password: "", password_confirmation: "" })
  const [deactivationUserId, setDeactivationUserId] = useState<number | null>(null)
  const [exportingConfig, setExportingConfig] = useState(false)
  const [importingConfig, setImportingConfig] = useState(false)
  const [exportDialogOpen, setExportDialogOpen] = useState(false)
  const [importDialogOpen, setImportDialogOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importError, setImportError] = useState("")
  const [activeSettingsSection, setActiveSettingsSection] = useState<SettingsSection>("general")
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null)
  const [settingsSectionNavPinned, setSettingsSectionNavPinned] = useState(false)
  const settingsSectionNavSentinelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setTimezone(initialTimezone)
    setLanguage(initialLanguage)
    setSavedTimezone(initialTimezone)
    setSavedLanguage(initialLanguage)
    setDefaultChatChannelFilter(initialDefaultChatChannelFilter)
    setSavedDefaultChatChannelFilter(initialDefaultChatChannelFilter)
    setWhatsappToken(initialWhatsappToken)
    setWhatsappWabaId(initialWhatsappWabaId)
    setWhatsappPhoneNumberId(initialWhatsappPhoneNumberId)
    setWhatsappVerifyToken(initialWhatsappVerifyToken)
    setAlephooBaseUrl(initialAlephooBaseUrl)
    setAlephooApiKey(initialAlephooApiKey)
    setAlephooTimeout(initialAlephooTimeout)
    setAlephooEndpoints(initialAlephooEndpoints)
    setSavedWhatsappToken(initialWhatsappToken)
    setSavedWhatsappWabaId(initialWhatsappWabaId)
    setSavedWhatsappPhoneNumberId(initialWhatsappPhoneNumberId)
    setSavedWhatsappVerifyToken(initialWhatsappVerifyToken)
    setSavedAlephooBaseUrl(initialAlephooBaseUrl)
    setSavedAlephooApiKey(initialAlephooApiKey)
    setSavedAlephooTimeout(initialAlephooTimeout)
    setSavedAlephooEndpoints(initialAlephooEndpoints)
    setWhatsappFlowId(initialWhatsAppFlowId)
    setSavedWhatsappFlowId(initialWhatsAppFlowId)
    setInactivityTimeoutMinutes(initialInactivityTimeoutMinutes)
    setInactivityTimeoutMessage(initialInactivityTimeoutMessage)
    setSavedInactivityTimeoutMinutes(initialInactivityTimeoutMinutes)
    setSavedInactivityTimeoutMessage(initialInactivityTimeoutMessage)
    setNoOperatorsNoticeMinutes(initialNoOperatorsNoticeMinutes)
    setNoOperatorsMessage(initialNoOperatorsMessage)
    setSavedNoOperatorsNoticeMinutes(initialNoOperatorsNoticeMinutes)
    setSavedNoOperatorsMessage(initialNoOperatorsMessage)
    setMaxAssignedChats(initialMaxAssignedChats)
    setSavedMaxAssignedChats(initialMaxAssignedChats)
    setWebchat(initialWebchat)
    setShowDailyWebchatFlows(false)
    setWebchatLogoFile(null)
    setWebchatLogoPreview("")
    setSavedWebchat(JSON.stringify(initialWebchat))
    setUsersState(users)
  }, [
    initialTimezone,
    initialLanguage,
    initialDefaultChatChannelFilter,
    initialWhatsappToken,
    initialWhatsappWabaId,
    initialWhatsappPhoneNumberId,
    initialWhatsappVerifyToken,
    initialAlephooBaseUrl,
    initialAlephooApiKey,
    initialAlephooTimeout,
    initialAlephooEndpoints,
    initialWhatsAppFlowId,
    initialInactivityTimeoutMinutes,
    initialInactivityTimeoutMessage,
    initialNoOperatorsNoticeMinutes,
    initialNoOperatorsMessage,
    initialMaxAssignedChats,
    initialWebchat,
    users,
  ])

  useEffect(() => () => {
    if (webchatLogoPreview.startsWith("blob:")) URL.revokeObjectURL(webchatLogoPreview)
  }, [webchatLogoPreview])

  useEffect(() => {
    const sentinel = settingsSectionNavSentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      ([entry]) => setSettingsSectionNavPinned(!entry.isIntersecting),
      { rootMargin: "-96px 0px 0px", threshold: 0 },
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [])

  const hasUnsavedGeneralChanges = useMemo(() => {
    return timezone !== savedTimezone || language !== savedLanguage || defaultChatChannelFilter !== savedDefaultChatChannelFilter
  }, [timezone, language, savedTimezone, savedLanguage, defaultChatChannelFilter, savedDefaultChatChannelFilter])

  const hasUnsavedIntegrationsChanges = useMemo(() => {
    return (
      whatsappToken !== savedWhatsappToken ||
      whatsappWabaId !== savedWhatsappWabaId ||
      whatsappPhoneNumberId !== savedWhatsappPhoneNumberId ||
      whatsappVerifyToken !== savedWhatsappVerifyToken ||
      alephooBaseUrl !== savedAlephooBaseUrl ||
      alephooApiKey !== savedAlephooApiKey ||
      alephooTimeout !== savedAlephooTimeout ||
      alephooEndpoints !== savedAlephooEndpoints ||
      [alephooV3BaseUrl, alephooV3Username, alephooV3Password, alephooV3Timeout].some((value, index) => value !== savedAlephooV3[index]) ||
      [autogestionBaseUrl, autogestionToken, autogestionTimeout].some((value, index) => value !== savedAutogestion[index])
    )
  }, [
    whatsappToken,
    whatsappWabaId,
    whatsappPhoneNumberId,
    whatsappVerifyToken,
    alephooBaseUrl,
    alephooApiKey,
    alephooTimeout,
    alephooEndpoints,
    savedWhatsappToken,
    savedWhatsappWabaId,
    savedWhatsappPhoneNumberId,
    savedWhatsappVerifyToken,
    savedAlephooBaseUrl,
    savedAlephooApiKey,
    savedAlephooTimeout,
    savedAlephooEndpoints,
    alephooV3BaseUrl, alephooV3Username, alephooV3Password, alephooV3Timeout, savedAlephooV3,
    autogestionBaseUrl, autogestionToken, autogestionTimeout, savedAutogestion,
  ])

  const hasUnsavedBotChanges = useMemo(() => {
    return (
      inactivityTimeoutMinutes !== savedInactivityTimeoutMinutes ||
      inactivityTimeoutMessage !== savedInactivityTimeoutMessage ||
      noOperatorsNoticeMinutes !== savedNoOperatorsNoticeMinutes ||
      noOperatorsMessage !== savedNoOperatorsMessage ||
      maxAssignedChats !== savedMaxAssignedChats
    )
  }, [
    inactivityTimeoutMinutes,
    inactivityTimeoutMessage,
    savedInactivityTimeoutMinutes,
    savedInactivityTimeoutMessage,
    noOperatorsNoticeMinutes,
    noOperatorsMessage,
    savedNoOperatorsNoticeMinutes,
    savedNoOperatorsMessage,
    maxAssignedChats,
    savedMaxAssignedChats,
  ])
  const hasUnsavedWhatsappFlowChanges = whatsappFlowId !== savedWhatsappFlowId
  const hasUnsavedWebchatChanges = JSON.stringify(webchat) !== savedWebchat || webchatLogoFile !== null
  const isWebchatFlowScheduleComplete = WEEKDAYS.every(({ key }) => Boolean(webchat.flow_schedule[key]))
  const hasCustomWebchatFlowSchedule = FLOW_DAY_GROUPS.some(({ days }) => new Set(days.map((day) => webchat.flow_schedule[day])).size > 1)

  const hasUnsavedSettingsChanges = hasUnsavedGeneralChanges || hasUnsavedIntegrationsChanges || hasUnsavedBotChanges || hasUnsavedWhatsappFlowChanges || hasUnsavedWebchatChanges

  const requestNavigation = (navigation: () => void) => {
    if (!hasUnsavedSettingsChanges) {
      navigation()
      return
    }

    setPendingNavigation(() => navigation)
  }

  const handleSaveGeneral = async () => {
    setSavingGeneral(true)
    setGeneralSaved(false)

    try {
      const csrfToken = document
        .querySelector('meta[name="csrf-token"]')
        ?.getAttribute("content")

      const res = await fetch(`${API_BASE}/api/settings/general`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}),
        },
        body: JSON.stringify({
          timezone,
          language,
          default_chat_channel_filter: defaultChatChannelFilter,
        }),
      })

      if (!res.ok) {
        const payload = await res.json().catch(() => null)
        console.error("Error guardando configuracion general", payload)
        toast.error("No se pudo guardar la configuracion general", {
          description: getErrorMessage(payload, "Revisa los datos e intenta nuevamente."),
        })
        return
      }

      setSavedTimezone(timezone)
      setSavedLanguage(language)
      setSavedDefaultChatChannelFilter(defaultChatChannelFilter)
      setGeneralSaved(true)
      toast.success("Configuracion general guardada", {
        description: "Los cambios de zona horaria, idioma y panel de chats se guardaron correctamente.",
      })
    } catch (err) {
      console.error("Error de red guardando configuracion general:", err)
      toast.error("Error de red", {
        description: "No se pudo guardar la configuracion general.",
      })
    } finally {
      setSavingGeneral(false)
    }
  }

  const handleSaveStorage = async () => {
    const parseDays = (value: string) => (value.trim() === "" ? null : Number(value))
    const botDays = parseDays(storageForm.botDays)
    const purgeDays = parseDays(storageForm.purgeDays)
    const validDays = (days: number | null) => days === null || (Number.isInteger(days) && days >= 1 && days <= 3650)

    if (!validDays(botDays) || !validDays(purgeDays)) {
      toast.error("Los días deben ser un número entero entre 1 y 3650, o quedar vacíos para desactivar la regla.")
      return
    }

    setSavingStorage(true)
    setStorageSaved(false)

    try {
      const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")

      const res = await fetch(`${API_BASE}/api/storage/retention`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}),
        },
        body: JSON.stringify({ bot_media_unused_days: botDays, trash_purge_days: purgeDays }),
      })

      if (!res.ok) {
        const payload = await res.json().catch(() => null)
        toast.error("No se pudieron guardar las reglas de almacenamiento", {
          description: getErrorMessage(payload, "Revisá los días e intentá nuevamente."),
        })
        return
      }

      setSavedStorageForm(storageForm)
      setStorageSaved(true)
      toast.success("Reglas de almacenamiento guardadas", {
        description: "Se aplicarán cada día a las 03:00.",
      })
    } catch (err) {
      console.error("Error de red guardando reglas de almacenamiento:", err)
      toast.error("Error de red", {
        description: "No se pudieron guardar las reglas de almacenamiento.",
      })
    } finally {
      setSavingStorage(false)
    }
  }

  const handleSaveBot = async () => {
    setSavingBot(true)
    setBotSaved(false)

    try {
      const csrfToken = document
        .querySelector('meta[name="csrf-token"]')
        ?.getAttribute("content")

      const res = await fetch(`${API_BASE}/api/settings/bot`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}),
        },
        body: JSON.stringify({
          inactivity_timeout_minutes: Number(inactivityTimeoutMinutes || 1440),
          inactivity_timeout_message: inactivityTimeoutMessage,
          no_operators_notice_minutes: Number(noOperatorsNoticeMinutes),
          no_operators_message: noOperatorsMessage,
          max_assigned_chats: Number(maxAssignedChats),
        }),
      })

      if (!res.ok) {
        const payload = await res.json().catch(() => null)
        console.error("Error guardando configuracion del bot", payload)
        toast.error("No se pudo guardar la configuracion del bot", {
          description: getErrorMessage(payload, "Revisa los datos del bot e intenta nuevamente."),
        })
        return
      }

      setSavedInactivityTimeoutMinutes(inactivityTimeoutMinutes)
      setSavedInactivityTimeoutMessage(inactivityTimeoutMessage)
      setSavedNoOperatorsNoticeMinutes(noOperatorsNoticeMinutes)
      setSavedNoOperatorsMessage(noOperatorsMessage)
      setSavedMaxAssignedChats(maxAssignedChats)
      setBotSaved(true)
      toast.success("Configuracion del bot guardada", {
        description: "Se actualizo la politica de inactividad del bot.",
      })
    } catch (err) {
      console.error("Error de red guardando configuracion del bot:", err)
      toast.error("Error de red", {
        description: "No se pudo guardar la configuracion del bot.",
      })
    } finally {
      setSavingBot(false)
    }
  }

  const handleSaveWhatsappFlow = async () => {
    if (whatsappFlowId === null) return
    setSavingWhatsappFlow(true)
    setWhatsappFlowSaved(false)
    try {
      const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")
      const res = await fetch(`${API_BASE}/api/settings/whatsapp-flow`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}),
        },
        body: JSON.stringify({ default_flow_id: whatsappFlowId }),
      })
      const payload = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error("No se pudo guardar el flujo de WhatsApp", {
          description: getErrorMessage(payload, "Elegí un flujo activo habilitado para WhatsApp o seleccioná Sin flujo."),
        })
        return
      }
      setSavedWhatsappFlowId(whatsappFlowId)
      setWhatsappFlowSaved(true)
      toast.success(whatsappFlowId === "none" ? "WhatsApp configurado sin flujo" : "Flujo de WhatsApp guardado")
    } catch (error) {
      console.error("Error guardando flujo de WhatsApp:", error)
      toast.error("Error de red", { description: "No se pudo guardar el flujo de WhatsApp." })
    } finally {
      setSavingWhatsappFlow(false)
    }
  }

  const handleSaveIntegrations = async () => {
    setSavingIntegrations(true)
    setIntegrationsSaved(false)

    try {
      const csrfToken = document
        .querySelector('meta[name="csrf-token"]')
        ?.getAttribute("content")

      const res = await fetch(`${API_BASE}/api/settings/integrations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}),
        },
        body: JSON.stringify({
          whatsapp: {
            token: whatsappToken,
            waba_id: whatsappWabaId,
            phone_number_id: whatsappPhoneNumberId,
            webhook_verify_token: whatsappVerifyToken,
          },
          alephoo: {
            base_url: alephooBaseUrl,
            api_key: alephooApiKey,
            timeout: Number(alephooTimeout || 30),
            enabled_endpoints: alephooEndpoints,
          },
          alephoo_v3: {
            base_url: alephooV3BaseUrl,
            username: alephooV3Username,
            password: alephooV3Password,
            timeout: Number(alephooV3Timeout || 30),
          },
          autogestion: {
            base_url: autogestionBaseUrl,
            token: autogestionToken,
            timeout: Number(autogestionTimeout || 15),
          },
        }),
      })

      if (!res.ok) {
        const payload = await res.json().catch(() => null)
        console.error("Error guardando integraciones", payload)
        toast.error("No se pudieron guardar las integraciones", {
          description: getErrorMessage(payload, "Revisa la configuracion de canales e integraciones."),
        })
        return
      }

      setSavedWhatsappToken(whatsappToken)
      setSavedWhatsappWabaId(whatsappWabaId)
      setSavedWhatsappPhoneNumberId(whatsappPhoneNumberId)
      setSavedWhatsappVerifyToken(whatsappVerifyToken)
      setSavedAlephooBaseUrl(alephooBaseUrl)
      setSavedAlephooApiKey(alephooApiKey)
      setSavedAlephooTimeout(alephooTimeout)
      setSavedAlephooEndpoints(alephooEndpoints)
      setSavedAlephooV3([alephooV3BaseUrl, alephooV3Username, alephooV3Password, alephooV3Timeout])
      setSavedAutogestion([autogestionBaseUrl, autogestionToken, autogestionTimeout])
      setIntegrationsSaved(true)
      toast.success("Integraciones guardadas", {
        description: "La configuracion de WhatsApp y Alephoo se guardo correctamente.",
      })
    } catch (err) {
      console.error("Error de red guardando integraciones:", err)
      toast.error("Error de red", {
        description: "No se pudieron guardar las integraciones.",
      })
    } finally {
      setSavingIntegrations(false)
    }
  }

  const handleTestAlephoo = async () => {
    setTestingAlephoo(true)
    setAlephooTestResult(null)

    try {
      const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")
      const res = await fetch(`${API_BASE}/api/settings/integrations/test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}),
        },
        body: JSON.stringify({
          base_url: alephooBaseUrl,
          api_key: alephooApiKey,
          timeout: Number(alephooTimeout || 30),
          enabled_endpoints: "",
          only_alephoo: true,
          alephoo_v3: {
            base_url: alephooV3BaseUrl,
            username: alephooV3Username,
            password: alephooV3Password,
            timeout: Number(alephooV3Timeout || 30),
          },
        }),
      })
      const payload = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error("No se pudo ejecutar la prueba", {
          description: getErrorMessage(payload, "Revisa la URL, API key y timeout."),
        })
        return
      }
      setAlephooTestResult(payload)
      if (payload?.ok) {
        toast.success("Todos los endpoints respondieron correctamente")
      } else {
        toast.error("Algunos endpoints presentan problemas", {
          description: `${payload?.summary?.failed ?? 0} de ${payload?.summary?.total ?? 0} pruebas fallaron.`,
        })
      }
    } catch (err) {
      console.error("Error probando Alephoo:", err)
      toast.error("Error de red", { description: "No se pudo iniciar la prueba de Alephoo." })
    } finally {
      setTestingAlephoo(false)
    }
  }

  const handleTestAdditionalIntegration = async (integration: "api_turnos" | "autogestion") => {
    const setLoading = integration === "api_turnos" ? setTestingApiTurnos : setTestingAutogestion
    const setResult = integration === "api_turnos" ? setApiTurnosTestResult : setAutogestionTestResult
    setLoading(true)
    setResult(null)
    try {
      const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")
      const res = await fetch(`${API_BASE}/api/settings/integrations/test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}),
        },
        body: JSON.stringify({
          integration,
          base_url: alephooBaseUrl,
          api_key: alephooApiKey,
          timeout: Number(alephooTimeout || 30),
          enabled_endpoints: "",
          autogestion: {
            base_url: autogestionBaseUrl,
            token: autogestionToken,
            timeout: Number(autogestionTimeout || 15),
          },
        }),
      })
      const payload = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error("No se pudo ejecutar la prueba", { description: getErrorMessage(payload, "Revisa la configuracion.") })
        return
      }
      setResult(payload)
      payload?.ok
        ? toast.success(`Prueba de ${integration === "api_turnos" ? "API Turnos" : "Autogestion"} correcta`)
        : toast.error("Algunos endpoints presentan problemas")
    } catch (err) {
      console.error("Error probando integracion:", err)
      toast.error("Error de red")
    } finally {
      setLoading(false)
    }
  }

  const handleOpenIntegrationTest = async (integration: "alephoo" | "api_turnos" | "autogestion") => {
    const names = { alephoo: "Alephoo v3", api_turnos: "API Turnos", autogestion: "Autogestion" }
    const catalogs: Record<string, Array<{ endpoint: string; method: string }>> = {
      alephoo: [{ endpoint: "/admision/turnos", method: "GET" }],
      api_turnos: [
        { endpoint: "/personas/{dni}", method: "GET" },
        { endpoint: "/especialidades", method: "GET" },
        { endpoint: "/profesionales/{especialidad}", method: "GET" },
        { endpoint: "/turnos/{profesional}/{especialidad}/{dias}", method: "GET" },
        { endpoint: "/obrasocial", method: "GET" },
        { endpoint: "/planes/{id}", method: "GET" },
        { endpoint: "/crear/persona", method: "OPTIONS" },
        { endpoint: "/crear/turno", method: "OPTIONS" },
        { endpoint: "/cancelarTurnos/{turno}", method: "OPTIONS" },
      ],
      autogestion: [{ endpoint: "/api/configuration", method: "GET" }],
    }
    const catalog = catalogs[integration]
    setIntegrationTestName(names[integration])
    setIntegrationTestModalOpen(true)
    setIntegrationTestLoading(true)
    setIntegrationTestResult(null)
    setVisibleIntegrationResults(0)
    setIntegrationTestItems(catalog.map((item) => ({ ...item, state: "pending" })))

    const completed: any[] = []
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")
    for (let index = 0; index < catalog.length; index += 1) {
      setIntegrationTestItems((current) => current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, state: "testing" } : item
      ))
      let result: any
      try {
        const res = await fetch(`${API_BASE}/api/settings/integrations/test`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}),
          },
          body: JSON.stringify({
            integration,
            only_alephoo: integration === "alephoo",
            base_url: alephooBaseUrl,
            api_key: alephooApiKey,
            timeout: Number(alephooTimeout || 30),
            enabled_endpoints: integration === "api_turnos" ? catalog[index].endpoint : "",
            alephoo_v3: {
              base_url: alephooV3BaseUrl,
              username: alephooV3Username,
              password: alephooV3Password,
              timeout: Number(alephooV3Timeout || 30),
            },
            autogestion: {
              base_url: autogestionBaseUrl,
              token: autogestionToken,
              timeout: Number(autogestionTimeout || 15),
            },
          }),
        })
        const payload = await res.json().catch(() => null)
        if (!res.ok) throw new Error(getErrorMessage(payload, "No se pudo ejecutar la prueba."))
        result = payload?.results?.[0] ?? {
          ...catalog[index], ok: false, status: null, duration_ms: 0, message: "El endpoint no devolvio resultado.",
        }
      } catch (err) {
        result = {
          ...catalog[index],
          ok: false,
          status: null,
          duration_ms: 0,
          message: err instanceof Error ? err.message : "Error de red.",
        }
      }
      completed.push(result)
      setIntegrationTestItems((current) => current.map((item, itemIndex) =>
        itemIndex === index ? { ...result, state: result.ok ? "success" : "error" } : item
      ))
    }
    const passed = completed.filter((item) => item.ok).length
    setIntegrationTestResult({
      ok: passed === completed.length,
      summary: { passed, failed: completed.length - passed, total: completed.length },
      results: completed,
    })
    setIntegrationTestLoading(false)
  }

  useEffect(() => {
    const total = integrationTestResult?.results?.length ?? 0
    if (!integrationTestModalOpen || integrationTestLoading || visibleIntegrationResults >= total) return
    const timer = window.setTimeout(
      () => setVisibleIntegrationResults((current) => Math.min(current + 1, total)),
      180,
    )
    return () => window.clearTimeout(timer)
  }, [integrationTestLoading, integrationTestModalOpen, integrationTestResult, visibleIntegrationResults])

  const handlePasteWhatsappToken = async () => {
    try {
      const text = await navigator.clipboard.readText()
      setWhatsappToken(text.trim())
      toast.success("Token pegado desde el portapapeles")
    } catch (err) {
      console.error("Error leyendo portapapeles:", err)
      toast.error("No se pudo leer el portapapeles", {
        description: "Revisa los permisos del navegador e intenta nuevamente.",
      })
    }
  }

  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase()
    return usersState.filter((user) => {
      const matchesQuery = !query || user.name.toLowerCase().includes(query) || user.email.toLowerCase().includes(query)
      const matchesStatus = userStatusFilter === "all" || (userStatusFilter === "active" ? user.is_active : !user.is_active)
      const matchesRole = userRoleFilter === "all" || String(user.role_id) === userRoleFilter
      return matchesQuery && matchesStatus && matchesRole
    })
  }, [usersState, userSearch, userStatusFilter, userRoleFilter])

  const userRequest = async (path: string, method: string, body: unknown) => {
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")
    const response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}) },
      body: JSON.stringify(body),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(getErrorMessage(payload, "No se pudo completar la operacion."))
    return payload
  }

  const openCreateUser = () => {
    setEditingUserId(null)
    setUserForm({ name: "", email: "", role_id: String(roles[roles.length - 1]?.id ?? 3), password: "", password_confirmation: "" })
    setUserDialogOpen(true)
  }

  const openEditUser = (user: typeof usersState[number]) => {
    setEditingUserId(user.id)
    setUserForm({ name: user.name, email: user.email, role_id: String(user.role_id), password: "", password_confirmation: "" })
    setUserDialogOpen(true)
  }

  const handleSaveUser = async () => {
    setSavingUser(true)
    try {
      const path = editingUserId ? `/api/settings/users/${editingUserId}` : "/api/settings/users"
      const payload = await userRequest(path, editingUserId ? "PUT" : "POST", {
        name: userForm.name, email: userForm.email, role_id: Number(userForm.role_id),
        ...(!editingUserId ? { password: userForm.password, password_confirmation: userForm.password_confirmation } : {}),
      })
      setUsersState((current) => editingUserId
        ? current.map((user) => user.id === editingUserId ? payload.user : user)
        : [...current, payload.user].sort((a, b) => a.name.localeCompare(b.name)))
      setUserDialogOpen(false)
      toast.success(editingUserId ? "Usuario actualizado" : "Usuario creado", {
        description: editingUserId ? "Los datos se guardaron correctamente." : "Debera cambiar la contraseña provisoria al ingresar.",
      })
    } catch (error) {
      toast.error("No se pudo guardar", { description: error instanceof Error ? error.message : undefined })
    } finally {
      setSavingUser(false)
    }
  }

  const handleUserStatus = async (user: typeof usersState[number]) => {
    const nextActive = !user.is_active
    setSavingUserId(user.id)
    try {
      const payload = await userRequest(`/api/settings/users/${user.id}/status`, "PUT", { is_active: nextActive })
      setUsersState((current) => current.map((item) => item.id === user.id ? payload.user : item))
      setDeactivationUserId(null)
      toast.success(nextActive ? "Usuario reactivado" : "Usuario dado de baja")
    } catch (error) {
      toast.error("No se pudo cambiar el estado", { description: error instanceof Error ? error.message : undefined })
    } finally {
      setSavingUserId(null)
    }
  }

  const handleResetPassword = async () => {
    if (!passwordDialogUserId) return
    setSavingUser(true)
    try {
      const payload = await userRequest(`/api/settings/users/${passwordDialogUserId}/password`, "PUT", passwordForm)
      setUsersState((current) => current.map((item) => item.id === passwordDialogUserId ? payload.user : item))
      setPasswordDialogUserId(null)
      setPasswordForm({ password: "", password_confirmation: "" })
      toast.success("Contraseña provisoria asignada", { description: "Las sesiones abiertas se cerraron y deberá cambiarla al ingresar." })
    } catch (error) {
      toast.error("No se pudo restablecer la contraseña", { description: error instanceof Error ? error.message : undefined })
    } finally {
      setSavingUser(false)
    }
  }

  const handleSaveWebchat = async () => {
    setSavingWebchat(true)
    setWebchatSaved(false)
    try {
      const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")
      const formData = new FormData()
      Object.entries(webchat).forEach(([key, value]) => formData.append(key, typeof value === "boolean" ? (value ? "1" : "0") : value === null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value)))
      if (webchatLogoFile) formData.append("logo", webchatLogoFile)
      const res = await fetch(`${API_BASE}/api/settings/webchat`, { method: "POST", headers: { Accept: "application/json", ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}) }, body: formData })
      if (!res.ok) { toast.error("No se pudo guardar Webchat", { description: getErrorMessage(await res.json().catch(() => null), "Revisá los datos e intentá nuevamente.") }); return }
      const payload = await res.json()
      const savedSettings = { ...webchat, ...(payload.settings?.webchat ?? {}) }
      setWebchat(savedSettings)
      setWebchatLogoFile(null)
      setWebchatLogoPreview("")
      setSavedWebchat(JSON.stringify(savedSettings))
      setWebchatSaved(true)
      toast.success("Configuración de Webchat guardada")
    } catch { toast.error("Error de red", { description: "No se pudo guardar la configuración de Webchat." }) } finally { setSavingWebchat(false) }
  }

  const holidayRequest = async (path: string, method: "POST" | "DELETE", body?: unknown) => {
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: { Accept: "application/json", "Content-Type": "application/json", ...(csrfToken ? { "X-CSRF-TOKEN": csrfToken } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const payload = await res.json().catch(() => null)
    if (!res.ok) throw new Error(getErrorMessage(payload, "Revisá los datos e intentá nuevamente."))
    return payload
  }

  const handleAddHoliday = async (date: string, name: string): Promise<boolean> => {
    setHolidaysBusy(true)
    try {
      const payload = await holidayRequest("/api/settings/holidays", "POST", { date, name })
      const added: Holiday = payload.holiday
      setHolidays((current) => [...current.filter((item) => item.id !== added.id), added].sort((a, b) => a.date.localeCompare(b.date)))
      toast.success("Feriado agregado")
      return true
    } catch (error) {
      toast.error("No se pudo agregar el feriado", { description: error instanceof Error ? error.message : undefined })
      return false
    } finally {
      setHolidaysBusy(false)
    }
  }

  const handleRemoveHoliday = async (holiday: Holiday) => {
    setHolidaysBusy(true)
    try {
      await holidayRequest(`/api/settings/holidays/${holiday.id}`, "DELETE")
      setHolidays((current) => current.filter((item) => item.id !== holiday.id))
      toast.success("Feriado quitado", { description: `${holiday.name} dejó de usar el flujo de feriados.` })
    } catch (error) {
      toast.error("No se pudo quitar el feriado", { description: error instanceof Error ? error.message : undefined })
    } finally {
      setHolidaysBusy(false)
    }
  }

  const handleImportHolidays = async () => {
    setHolidaysBusy(true)
    try {
      const payload = await holidayRequest("/api/settings/holidays/import", "POST", { year: holidayYear })
      setHolidays(await fetchHolidays(holidayYear))
      toast.success(`Feriados de ${holidayYear} cargados`, { description: `${payload.created} nuevos, ${payload.removed} quitados por el calendario.` })
    } catch (error) {
      toast.error("No se pudo cargar el calendario", { description: error instanceof Error ? error.message : undefined })
    } finally {
      setHolidaysBusy(false)
    }
  }

  const handleExportConfig = async () => {
    setExportingConfig(true)

    try {
      toast.info("Exportacion iniciada", {
        description: "Se esta descargando el archivo de configuracion del sistema.",
      })
      window.location.href = `${API_BASE}/api/settings/export`
      setExportDialogOpen(false)
    } finally {
      window.setTimeout(() => setExportingConfig(false), 1200)
    }
  }

  const handleImportConfig = async () => {
    if (!importFile) {
      setImportError("Selecciona un archivo JSON exportado para continuar.")
      return
    }

    setImportingConfig(true)
    setImportError("")

    try {
      const formData = new FormData()
      formData.append("file", importFile)

      const res = await fetch(`${API_BASE}/api/settings/import`, {
        method: "POST",
        headers: {
          Accept: "application/json",
        },
        body: formData,
      })

      const payload = await res.json().catch(() => null)

      if (!res.ok) {
        const message = getErrorMessage(
          payload,
          "No se pudo importar la configuracion. Verifica que el archivo sea valido.",
        )
        setImportError(message)
        toast.error("Importacion fallida", {
          description: message,
        })
        return
      }

      setImportDialogOpen(false)
      setImportFile(null)
      toast.success("Configuracion importada", {
        description: "La importacion se completo correctamente. La pantalla se recargara para reflejar los cambios.",
      })
      window.location.reload()
    } catch (err) {
      console.error("Error de red importando configuracion:", err)
      setImportError("Hubo un problema de red importando la configuracion.")
      toast.error("Error de red", {
        description: "Hubo un problema de red importando la configuracion.",
      })
    } finally {
      setImportingConfig(false)
    }
  }

  return (
    <AppShell
      currentPath="/settings-panel"
      title="Configuracion"
      subtitle="Modulo central para administrar opciones globales del sistema."
      leading={<AppShellBackButton onClick={() => requestNavigation(() => window.history.back())} />}
      onNavigate={(href) => requestNavigation(() => { window.location.href = href })}
      actions={
        <>
          <Button
            variant="outline"
            className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            onClick={() => {
              setImportError("")
              setImportDialogOpen(true)
            }}
          >
            <Upload className="mr-2 h-4 w-4" />
            Importar configuracion
          </Button>
          <Button className="bg-white text-[#013765] hover:bg-slate-100" onClick={() => setExportDialogOpen(true)}>
            <Download className="mr-2 h-4 w-4" />
            Exportar configuracion
          </Button>
        </>
      }
      contentClassName="container mx-auto flex flex-col gap-6 px-6 pb-32 pt-8"
    >
        <div ref={settingsSectionNavSentinelRef} className="-mb-6 h-px" aria-hidden />
        <Card className={cn(
          "sticky top-24 z-20 transition-colors duration-200",
          settingsSectionNavPinned
            ? "border-[#b7cedf] bg-[#eaf3f8] shadow-md"
            : "border-[#dbe5ef] bg-white shadow-sm",
        )}>
          <CardHeader className={cn(
            "transition-[padding] duration-200",
            settingsSectionNavPinned ? "h-14 justify-center space-y-0 px-3 py-0 sm:px-4" : "space-y-4",
          )}>
            <div className={settingsSectionNavPinned ? "hidden" : ""}>
              <CardTitle className="text-[#013765]">Áreas de configuración</CardTitle>
              <CardDescription className="text-[#013765]/70">Elegí un área.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {([
                ["general", "General", Settings, hasUnsavedGeneralChanges],
                ["integrations", "Integraciones", Waypoints, hasUnsavedIntegrationsChanges],
                ["bot", "Bot", Bot, hasUnsavedBotChanges],
                ["whatsapp", "WhatsApp", MessageCircle, hasUnsavedWhatsappFlowChanges],
                ["webchat", "Webchat", Globe2, hasUnsavedWebchatChanges],
                ["storage", "Almacenamiento", HardDrive, hasUnsavedStorageChanges],
                ["users", "Usuarios", UsersRound, false],
              ] as const).map(([section, label, Icon, hasChanges]) => (
                <Button
                  key={section}
                  type="button"
                  variant="outline"
                  className={cn(
                    "relative border-[#dbe5ef] text-[#013765] hover:bg-[#013765]/[0.04]",
                    activeSettingsSection === section ? "bg-[#013765] text-white hover:bg-[#024a8a] hover:text-white" : "",
                  )}
                  onClick={() => setActiveSettingsSection(section)}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  {label}
                  {hasChanges ? <span className={cn("ml-1.5 h-2 w-2 rounded-full", activeSettingsSection === section ? "bg-amber-300" : "bg-amber-500")} aria-label="Cambios sin guardar" /> : null}
                </Button>
              ))}
            </div>
          </CardHeader>
        </Card>

        {activeSettingsSection !== "users" ? (
          <div className="fixed bottom-4 left-1/2 z-40 w-fit max-w-[calc(100vw-2rem)] -translate-x-1/2">
            {activeSettingsSection === "storage" ? (
              <div className="flex flex-col items-center gap-1.5 text-center">
                <Button className="bg-[#013765] text-white hover:bg-[#024a8a]" onClick={handleSaveStorage} disabled={savingStorage || !hasUnsavedStorageChanges}>{savingStorage ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Guardando...</> : "Guardar reglas de almacenamiento"}</Button>
                <p className="text-xs text-[#013765]/70">{hasUnsavedStorageChanges ? "Hay cambios sin guardar." : storageSaved ? "Configuración guardada." : "Sin cambios pendientes."}</p>
              </div>
            ) : null}
            {activeSettingsSection === "general" ? (
              <div className="flex flex-col items-center gap-1.5 text-center">
                <Button className="bg-[#013765] text-white hover:bg-[#024a8a]" onClick={handleSaveGeneral} disabled={savingGeneral || !hasUnsavedGeneralChanges}>{savingGeneral ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Guardando...</> : "Guardar configuración general"}</Button>
                <p className="text-xs text-[#013765]/70">{hasUnsavedGeneralChanges ? "Hay cambios sin guardar." : generalSaved ? "Configuración guardada." : "Sin cambios pendientes."}</p>
              </div>
            ) : null}
            {activeSettingsSection === "bot" ? (
              <div className="flex flex-col items-center gap-1.5 text-center">
                <Button className="bg-[#013765] text-white hover:bg-[#024a8a]" onClick={handleSaveBot} disabled={savingBot || !hasUnsavedBotChanges}>{savingBot ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Guardando...</> : "Guardar configuración del bot"}</Button>
                <p className="text-xs text-[#013765]/70">{hasUnsavedBotChanges ? "Hay cambios sin guardar." : botSaved ? "Configuración guardada." : "Sin cambios pendientes."}</p>
              </div>
            ) : null}
            {activeSettingsSection === "whatsapp" ? (
              <div className="flex flex-col items-center gap-1.5 text-center">
                <Button className="bg-[#013765] text-white hover:bg-[#024a8a]" onClick={handleSaveWhatsappFlow} disabled={savingWhatsappFlow || !hasUnsavedWhatsappFlowChanges || whatsappFlowId === null}>{savingWhatsappFlow ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Guardando...</> : "Guardar configuración de WhatsApp"}</Button>
                <p className="text-xs text-[#013765]/70">{hasUnsavedWhatsappFlowChanges ? "Hay cambios sin guardar." : whatsappFlowSaved ? "Configuración guardada." : "Sin cambios pendientes."}</p>
              </div>
            ) : null}
            {activeSettingsSection === "integrations" ? (
              <div className="flex flex-col items-center gap-1.5 text-center">
                <Button className="bg-[#013765] text-white hover:bg-[#024a8a]" onClick={handleSaveIntegrations} disabled={savingIntegrations || !hasUnsavedIntegrationsChanges}>{savingIntegrations ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Guardando...</> : "Guardar canales e integraciones"}</Button>
                <p className="text-xs text-[#013765]/70">{hasUnsavedIntegrationsChanges ? "Hay cambios sin guardar." : integrationsSaved ? "Configuración guardada." : "Sin cambios pendientes."}</p>
              </div>
            ) : null}
            {activeSettingsSection === "webchat" ? (
              <div className="flex flex-col items-center gap-1.5 text-center">
                <Button className="bg-[#013765] text-white hover:bg-[#024a8a]" onClick={handleSaveWebchat} disabled={savingWebchat || !hasUnsavedWebchatChanges || !isWebchatFlowScheduleComplete}>{savingWebchat ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Guardando...</> : "Guardar configuración de Webchat"}</Button>
                <p className="text-xs text-[#013765]/70">{hasUnsavedWebchatChanges ? "Hay cambios sin guardar." : webchatSaved ? "Configuración guardada." : "Sin cambios pendientes."}</p>
              </div>
            ) : null}
          </div>
        ) : null}

        {activeSettingsSection === "whatsapp" ? (
          <Card className="border-[#dbe5ef] bg-white">
            <CardHeader>
              <CardTitle className="text-[#013765]">Configuración de WhatsApp</CardTitle>
              <CardDescription className="text-[#013765]/70">Elegí el flujo que responderá en WhatsApp o seleccioná “Sin flujo” para desactivar las respuestas automáticas por flujo.</CardDescription>
            </CardHeader>
            <CardContent>
              <SettingsGroup title="Flujo del canal" description="Solo aparecen flujos activos y habilitados para WhatsApp.">
                <div className="max-w-xl space-y-2">
                  <label className="text-sm font-medium text-[#013765]">Flujo asignado</label>
                  <Select
                    value={whatsappFlowId === null ? "none" : String(whatsappFlowId)}
                    onValueChange={(value) => setWhatsappFlowId(value === "none" ? "none" : Number(value))}
                  >
                    <SelectTrigger className="h-20 border-dashed border-[#013765]/25 bg-[#013765]/[0.03] px-3 hover:border-[#013765]/45 hover:bg-[#013765]/[0.06]">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-white text-[#013765] shadow-sm"><MessageCircle className="h-5 w-5" /></span>
                        <span className="min-w-0 text-left">
                          <span className="block truncate text-sm font-medium text-[#013765]">{whatsappFlowId === "none" ? "Sin flujo" : botFlows.find((flow) => flow.id === whatsappFlowId)?.name ?? "Seleccioná un flujo"}</span>
                          <span className="mt-0.5 block text-xs text-[#013765]/65">Hacé clic para cambiarlo</span>
                        </span>
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sin flujo</SelectItem>
                      {botFlows.filter((flow) => flow.channels?.includes("whatsapp")).map((flow) => (
                        <SelectItem key={flow.id} value={String(flow.id)}>{flow.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-[#013765]/70">Sin flujo: los mensajes entrantes se guardan en los chats, pero WhatsApp no inicia ni continúa una automatización.</p>
                  {botFlows.filter((flow) => flow.channels?.includes("whatsapp")).length === 0 ? (
                    <p className="text-xs text-amber-700">No hay flujos activos habilitados para WhatsApp.</p>
                  ) : null}
                </div>
              </SettingsGroup>
            </CardContent>
          </Card>
        ) : null}

        {activeSettingsSection === "webchat" ? (
          <Card className="border-[#dbe5ef] bg-white">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-[#013765]">Configuración de Webchat</CardTitle>
                  <CardDescription className="mt-1 text-[#013765]/70">Administrá la disponibilidad y la experiencia de quienes usan el canal público.</CardDescription>
                </div>
                <div className="inline-flex gap-1 rounded-lg border border-[#cbd8e5] bg-white p-1 shadow-sm" role="group" aria-label="Estado de disponibilidad del Webchat">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setWebchat((v) => ({ ...v, enabled: true }))}
                    className={cn("h-9 gap-2 px-3 text-xs", webchat.enabled ? "bg-[#013765] text-white hover:bg-[#024a8a]" : "bg-transparent text-[#013765] hover:bg-[#013765]/[0.06]")}
                    aria-pressed={webchat.enabled}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Activo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setWebchat((v) => ({ ...v, enabled: false }))}
                    className={cn("h-9 gap-2 px-3 text-xs", !webchat.enabled ? "bg-[#013765] text-white hover:bg-[#024a8a]" : "bg-transparent text-[#013765]/70 hover:bg-[#013765]/[0.06]")}
                    aria-pressed={!webchat.enabled}
                  >
                      <Wrench className="h-4 w-4" /> Mantenimiento
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-8">
              <section className="border-t border-[#dbe5ef] pt-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Disponibilidad</label><Select value={webchat.availability_mode} onValueChange={(value: "always" | "schedule") => setWebchat((v) => ({ ...v, availability_mode: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="always">Siempre disponible</SelectItem><SelectItem value="schedule">Según horario</SelectItem></SelectContent></Select></div>
                  {webchat.availability_mode === "schedule" ? <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Horario de atención</label><div className="flex items-center gap-2"><Select value={webchat.schedule_start} onValueChange={(value) => setWebchat((v) => ({ ...v, schedule_start: value }))}><SelectTrigger aria-label="Horario de inicio" className="min-w-0 flex-1 tabular-nums"><SelectValue /></SelectTrigger><SelectContent>{TIME_OPTIONS.map((time) => <SelectItem key={time} value={time}>{time}</SelectItem>)}</SelectContent></Select><ArrowRight className="h-4 w-4 shrink-0 text-[#013765]/55" aria-hidden="true" /><Select value={webchat.schedule_end} onValueChange={(value) => setWebchat((v) => ({ ...v, schedule_end: value }))}><SelectTrigger aria-label="Horario de fin" className="min-w-0 flex-1 tabular-nums"><SelectValue /></SelectTrigger><SelectContent>{TIME_OPTIONS.map((time) => <SelectItem key={time} value={time}>{time}</SelectItem>)}</SelectContent></Select></div></div> : null}
                  {webchat.availability_mode === "schedule" ? <div className="md:col-span-2 flex items-center justify-between gap-4 rounded-xl border border-[#d7e3ee] bg-[#f7fafc] px-4 py-3"><div><p className="text-sm font-medium text-[#013765]">El bot atiende fuera de horario</p><p className="mt-0.5 text-xs text-[#013765]/65">Las conversaciones seguirán con el bot; las derivaciones a operadores quedarán en espera.</p></div><Button type="button" size="sm" onClick={() => setWebchat((v) => ({ ...v, bot_available_outside_schedule: !v.bot_available_outside_schedule }))} className={cn("shrink-0 gap-2", webchat.bot_available_outside_schedule ? "bg-[#013765] text-white hover:bg-[#024a8a]" : "border border-[#cbd8e5] bg-white text-[#013765] hover:bg-[#013765]/[0.06]")} aria-pressed={webchat.bot_available_outside_schedule}>{webchat.bot_available_outside_schedule ? <Check className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{webchat.bot_available_outside_schedule ? "Activado" : "Desactivado"}</Button></div> : null}
                  <div className="space-y-1.5 md:col-span-2"><label className="text-sm font-medium text-[#013765]">Mensaje fuera de horario o deshabilitado</label><Textarea className="w-1/2" rows={2} value={webchat.offline_message} onChange={(e) => setWebchat((v) => ({ ...v, offline_message: e.target.value }))} /></div>
                </div>
              </section>
              <SettingsGroup title="Flujos por día" description="Asigná flujos para días hábiles, fines de semana, feriados y, opcionalmente, fuera del horario de operadores.">
                <div className="grid gap-4 lg:grid-cols-2">
                  {FLOW_DAY_GROUPS.map(({ key, label, daysLabel, days }) => {
                    const selectedIds = new Set(days.map((day) => webchat.flow_schedule[day]))
                    const selectedId = selectedIds.size === 1 ? webchat.flow_schedule[days[0]] : null
                    return (
                      <div key={key} className="rounded-2xl border border-[#dbe5ef] bg-[#f8fafc] p-4 sm:p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-[#013765]">{label}</h3>
                            <p className="mt-0.5 text-xs text-[#013765]/60">{daysLabel}</p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {days.map((day) => {
                              const dayLabel = WEEKDAYS.find((item) => item.key === day)?.label ?? day
                              return <span key={day} className="rounded-full border border-[#d5e1ec] bg-white px-2.5 py-1 text-[11px] font-medium text-[#013765]/75">{dayLabel}</span>
                            })}
                          </div>
                        </div>
                        <Select
                          value={selectedId ? String(selectedId) : ""}
                          onValueChange={(value) => setWebchat((current) => ({
                            ...current,
                            flow_schedule: days.reduce((schedule, day) => ({ ...schedule, [day]: Number(value) }), current.flow_schedule),
                          }))}
                        >
                          <SelectTrigger className="h-[72px] border-dashed border-[#013765]/25 bg-[#013765]/[0.03] px-3 hover:border-[#013765]/45 hover:bg-[#013765]/[0.06]">
                            <div className="flex min-w-0 items-center gap-3 text-left">
                              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-[#013765] shadow-sm"><Waypoints className="h-5 w-5" /></span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-[#013765]">{selectedId ? botFlows.find((flow) => flow.id === selectedId)?.name : selectedIds.size > 1 ? "Varios flujos asignados" : "Seleccioná un flujo"}</span>
                                <span className="mt-0.5 block truncate text-xs text-[#013765]/65">{selectedIds.size > 1 ? "Hacé clic para aplicar uno a todos estos días" : "Hacé clic para cambiarlo"}</span>
                              </span>
                            </div>
                          </SelectTrigger>
                          <SelectContent>
                            {botFlows.filter((flow) => flow.channels?.includes("webchat")).map((flow) => (
                              <SelectItem key={flow.id} value={String(flow.id)}>{flow.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )
                  })}
                </div>
                {webchat.availability_mode === "schedule" ? (
                  <div className="mt-4 rounded-2xl border border-[#dbe5ef] bg-[#f8fafc] p-4 sm:p-5">
                    <div className="mb-3">
                      <h3 className="text-sm font-semibold text-[#013765]">Fuera del horario de operadores</h3>
                      <p className="mt-0.5 text-xs text-[#013765]/60">Si el bot atiende fuera de horario, este flujo reemplazará al asignado al día mientras los operadores no estén disponibles. Si no seleccionás uno, se usará el flujo del día.</p>
                    </div>
                    <Select
                      value={webchat.outside_schedule_flow_id ? String(webchat.outside_schedule_flow_id) : "day-schedule"}
                      onValueChange={(value) => setWebchat((current) => ({
                        ...current,
                        outside_schedule_flow_id: value === "day-schedule" ? null : Number(value),
                      }))}
                    >
                      <SelectTrigger className="h-[72px] border-dashed border-[#013765]/25 bg-[#013765]/[0.03] px-3 hover:border-[#013765]/45 hover:bg-[#013765]/[0.06]">
                        <div className="flex min-w-0 items-center gap-3 text-left">
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-[#013765] shadow-sm"><Waypoints className="h-5 w-5" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-[#013765]">{webchat.outside_schedule_flow_id ? botFlows.find((flow) => flow.id === webchat.outside_schedule_flow_id)?.name ?? "Flujo fuera de horario" : "Usar flujo asignado al día"}</span>
                            <span className="mt-0.5 block truncate text-xs text-[#013765]/65">Hacé clic para cambiarlo</span>
                          </span>
                        </div>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="day-schedule">Usar flujo asignado al día</SelectItem>
                        {botFlows.filter((flow) => flow.channels?.includes("webchat")).map((flow) => (
                          <SelectItem key={flow.id} value={String(flow.id)}>{flow.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                <div className="mt-4 rounded-2xl border border-[#dbe5ef] bg-[#f8fafc] p-4 sm:p-5">
                  <div className="mb-3">
                    <h3 className="text-sm font-semibold text-[#013765]">Feriados</h3>
                    <p className="mt-0.5 text-xs text-[#013765]/60">En los días marcados como feriado (ver abajo) se usa este flujo. Si no seleccionás uno, se usa el flujo del día.</p>
                  </div>
                  <Select
                    value={webchat.holiday_flow_id ? String(webchat.holiday_flow_id) : "day-schedule"}
                    onValueChange={(value) => setWebchat((current) => ({
                      ...current,
                      holiday_flow_id: value === "day-schedule" ? null : Number(value),
                    }))}
                  >
                    <SelectTrigger className="h-[72px] border-dashed border-[#013765]/25 bg-[#013765]/[0.03] px-3 hover:border-[#013765]/45 hover:bg-[#013765]/[0.06]">
                      <div className="flex min-w-0 items-center gap-3 text-left">
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-[#013765] shadow-sm"><CalendarDays className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-[#013765]">{webchat.holiday_flow_id ? botFlows.find((flow) => flow.id === webchat.holiday_flow_id)?.name ?? "Flujo de feriados" : "Usar flujo asignado al día"}</span>
                          <span className="mt-0.5 block truncate text-xs text-[#013765]/65">Hacé clic para cambiarlo</span>
                        </span>
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="day-schedule">Usar flujo asignado al día</SelectItem>
                      {botFlows.filter((flow) => flow.channels?.includes("webchat")).map((flow) => (
                        <SelectItem key={flow.id} value={String(flow.id)}>{flow.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <button type="button" onClick={() => setShowDailyWebchatFlows((value) => !value)} className="mt-4 text-sm font-medium text-[#013765] underline decoration-[#013765]/30 underline-offset-4 transition hover:decoration-[#013765]">
                  {showDailyWebchatFlows ? "Ocultar configuración por día" : hasCustomWebchatFlowSchedule ? "Ver configuración personalizada por día" : "Personalizar por día"}
                </button>
                {showDailyWebchatFlows ? (
                  <div className="mt-4 grid gap-3 rounded-2xl border border-[#dbe5ef] bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
                    {WEEKDAYS.map(({ key, label }) => (
                      <div key={key} className="space-y-1.5">
                        <label className="text-sm font-medium text-[#013765]">{label}</label>
                        <Select
                          value={webchat.flow_schedule[key] ? String(webchat.flow_schedule[key]) : ""}
                          onValueChange={(value) => setWebchat((current) => ({
                            ...current,
                            flow_schedule: { ...current.flow_schedule, [key]: Number(value) },
                          }))}
                        >
                          <SelectTrigger className="h-[72px] border-dashed border-[#013765]/25 bg-[#013765]/[0.03] px-3 hover:border-[#013765]/45 hover:bg-[#013765]/[0.06]">
                            <div className="flex min-w-0 items-center gap-3 text-left">
                              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-[#013765] shadow-sm"><Waypoints className="h-5 w-5" /></span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-[#013765]">{botFlows.find((flow) => flow.id === webchat.flow_schedule[key])?.name ?? "Seleccioná un flujo"}</span>
                                <span className="mt-0.5 block truncate text-xs text-[#013765]/65">Hacé clic para cambiarlo</span>
                              </span>
                            </div>
                          </SelectTrigger>
                          <SelectContent>
                            {botFlows.filter((flow) => flow.channels?.includes("webchat")).map((flow) => (
                              <SelectItem key={flow.id} value={String(flow.id)}>{flow.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                ) : null}
                {!isWebchatFlowScheduleComplete ? (
                  <p className="mt-2 text-xs text-amber-700">Seleccioná un flujo para cada día antes de guardar.</p>
                ) : null}
              </SettingsGroup>
              <SettingsGroup
                title="Calendario de feriados"
                description="Si hoy es feriado, el bot usa el flujo de feriados. La lista sale de un calendario público de Argentina; podés agregar o quitar días a mano. Los cambios se guardan al instante."
              >
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dbe5ef] bg-[#f8fafc] p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[#013765] shadow-sm"><CalendarDays className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#013765]">{holidaysLoading ? "Cargando feriados..." : `${holidays.length} feriados en ${holidayYear}`}</p>
                      <p className="text-xs text-[#013765]/65">Abrí el calendario para revisarlos, agregar o quitar días.</p>
                    </div>
                  </div>
                  <Button type="button" variant="outline" className="gap-2 border-[#cbd8e5] text-[#013765] hover:bg-[#013765]/[0.06]" onClick={() => setHolidaysOpen(true)}>
                    <CalendarDays className="h-4 w-4" /> Abrir calendario
                  </Button>
                </div>
                <HolidayCalendarDialog
                  open={holidaysOpen}
                  onOpenChange={setHolidaysOpen}
                  year={holidayYear}
                  onYearChange={setHolidayYear}
                  holidays={holidays}
                  loading={holidaysLoading}
                  busy={holidaysBusy}
                  onAdd={handleAddHoliday}
                  onRemove={handleRemoveHoliday}
                  onImport={handleImportHolidays}
                />
              </SettingsGroup>
              <SettingsGroup title="Experiencia pública" description="Textos que ve la persona antes y durante la conversación.">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Título</label><Input value={webchat.subtitle} onChange={(e) => setWebchat((v) => ({ ...v, subtitle: e.target.value }))} /></div><div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Nombre</label><Input value={webchat.title} onChange={(e) => setWebchat((v) => ({ ...v, title: e.target.value }))} /></div>
                </div>
              </SettingsGroup>
              <SettingsGroup title="Publicación" description="Configurá el logo que se mostrará en el canal público.">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Logo</label><label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[#013765]/25 bg-[#013765]/[0.03] p-3 transition-colors hover:border-[#013765]/45 hover:bg-[#013765]/[0.06]"><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(event) => { const file = event.target.files?.[0] ?? null; setWebchatLogoFile(file); setWebchatLogoPreview(file ? URL.createObjectURL(file) : "") }} /><span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-2 text-[#013765] shadow-sm"><img src={webchatLogoPreview || (webchat.logo_url ? webchatLogoUrl(webchat.logo_url) : `${import.meta.env.VITE_APP_URL}/images/hu_icon_new.png`)} alt="Vista previa del logo" className="h-full w-full object-contain" onError={(event) => { event.currentTarget.src = `${import.meta.env.VITE_APP_URL}/images/hu_icon_new.png` }} /></span><span className="min-w-0"><span className="block text-sm font-medium text-[#013765]">{webchatLogoFile ? webchatLogoFile.name : webchat.logo_url ? "Logo actual" : "Seleccionar imagen"}</span><span className="mt-0.5 block text-xs text-[#013765]/65">Hacé clic para cambiarlo · PNG, JPG, WebP o SVG</span></span><Upload className="ml-auto h-4 w-4 shrink-0 text-[#013765]/65" /></label></div>
                </div>
              </SettingsGroup>
            </CardContent>
          </Card>
        ) : null}

        {activeSettingsSection === "storage" ? (
        <Card className="border-[#dbe5ef] bg-white">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[#013765]">Almacenamiento</CardTitle>
                <CardDescription className="text-[#013765]/70">
                  Reglas automáticas para los archivos del disco. Se aplican cada día a las 03:00.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <SettingsGroup
              title="Medios del bot sin uso"
              description="Cuántos días sin uso tiene que tener un medio del bot para pasar a papelera. Dejá vacío para desactivar la regla."
            >
              <div className="max-w-xs space-y-1.5">
                <label htmlFor="storage-bot-days" className="text-sm font-medium text-[#013765]">Días</label>
                <Input
                  id="storage-bot-days"
                  type="number"
                  min={1}
                  max={3650}
                  placeholder="Desactivada"
                  value={storageForm.botDays}
                  onChange={(event) => setStorageForm((current) => ({ ...current, botDays: event.target.value }))}
                />
              </div>
            </SettingsGroup>

            <SettingsGroup
              title="Papelera"
              description="Cuántos días tiene que estar un archivo en papelera antes de borrarse definitivamente, si sigue sin uso. Lo que se borra no se recupera. Dejá vacío para desactivar la regla."
            >
              <div className="max-w-xs space-y-1.5">
                <label htmlFor="storage-purge-days" className="text-sm font-medium text-[#013765]">Días</label>
                <Input
                  id="storage-purge-days"
                  type="number"
                  min={1}
                  max={3650}
                  placeholder="Desactivada"
                  value={storageForm.purgeDays}
                  onChange={(event) => setStorageForm((current) => ({ ...current, purgeDays: event.target.value }))}
                />
              </div>
            </SettingsGroup>

            <p className="text-xs text-[#013765]/65">
              Los adjuntos de chats no entran en la regla de medios del bot. Las reglas nunca desvinculan mensajes.
            </p>
          </CardContent>
        </Card>
        ) : null}

        {activeSettingsSection === "users" ? (
        <Card className="border-[#dbe5ef] bg-white">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[#013765]">Gestion de usuarios</CardTitle>
                <CardDescription className="text-[#013765]/70">
                  Crea cuentas, administra sus accesos y conserva el historial de usuarios dados de baja.
                </CardDescription>
              </div>
              <Button className="bg-[#013765] text-white hover:bg-[#024a8a]" onClick={openCreateUser}>
                <Plus className="mr-2 h-4 w-4" /> Nuevo usuario
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_180px_180px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input type="search" name="settings-user-search" autoComplete="off" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Buscar por nombre o correo" className="pl-9" />
              </div>
              <Select value={userStatusFilter} onValueChange={setUserStatusFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los estados</SelectItem>
                  <SelectItem value="active">Activos</SelectItem>
                  <SelectItem value="inactive">Dados de baja</SelectItem>
                </SelectContent>
              </Select>
              <Select value={userRoleFilter} onValueChange={setUserRoleFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los roles</SelectItem>
                  {roles.map((role) => <SelectItem key={role.id} value={String(role.id)}>{role.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="surface-nested overflow-hidden rounded-xl border border-[#cbd8e5] bg-white shadow-sm">
              <div className="hidden gap-3 border-b border-[#dbe5ef] bg-[#013765]/[0.03] px-4 py-3 text-xs font-medium text-[#013765]/70 md:grid md:grid-cols-[minmax(0,1.4fr)_150px_130px_210px]">
                <span>Usuario</span>
                <span>Rol</span>
                <span>Estado</span>
                <span className="text-right">Accion</span>
              </div>

              <div className="divide-y divide-[#dbe5ef]">
                {filteredUsers.map((user) => {
                  const isSaving = savingUserId === user.id
                  const isCurrentUser = currentUserId === user.id

                  return (
                    <div
                      key={user.id}
                      className={cn(
                        "grid grid-cols-1 gap-3 px-4 py-4 md:grid-cols-[minmax(0,1.4fr)_150px_130px_210px] md:items-center",
                        isCurrentUser ? "bg-slate-50/80" : "", !user.is_active ? "opacity-70" : "",
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-[#013765]">{user.name}</p>
                          {isCurrentUser ? (
                            <Badge variant="secondary" className="bg-slate-200 text-slate-700">
                              Tu usuario
                            </Badge>
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-[#013765]/65">{user.email}</p>
                        {user.requests_password && user.is_active ? <p className="mt-1 text-[11px] text-amber-700">Cambio de contraseña pendiente</p> : null}
                      </div>

                      <div><span className="text-[11px] font-medium uppercase text-slate-500 md:hidden">Rol: </span><span className="text-sm text-[#013765]">{user.role_label}</span></div>
                      <div>
                        <Badge className={user.is_active ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100" : "bg-slate-200 text-slate-700 hover:bg-slate-200"}>
                          {user.is_active ? "Activo" : "Baja"}
                        </Badge>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <Button variant="outline" size="icon" title="Editar usuario" onClick={() => openEditUser(user)}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="outline" size="icon" disabled={isCurrentUser} title={isCurrentUser ? "Cambia tu contraseña desde Perfil" : "Asignar contraseña provisoria"} onClick={() => { setPasswordDialogUserId(user.id); setPasswordForm({ password: "", password_confirmation: "" }) }}>
                          <KeyRound className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="icon" disabled={isSaving || isCurrentUser} title={user.is_active ? "Dar de baja" : "Reactivar"} onClick={() => user.is_active ? setDeactivationUserId(user.id) : handleUserStatus(user)} className={user.is_active ? "text-red-700" : "text-emerald-700"}>
                          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : user.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  )
                })}
                {filteredUsers.length === 0 ? <div className="px-4 py-10 text-center text-sm text-slate-500">No hay usuarios que coincidan con los filtros.</div> : null}
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-[#013765]/20 bg-[#013765]/[0.03] px-4 py-3 text-xs text-[#013765]/70">
              Las bajas son reversibles y conservan el historial. No podes darte de baja ni quitar permisos al ultimo administrador activo.
            </div>
          </CardContent>
        </Card>
        ) : null}

        {activeSettingsSection === "general" ? (
        <Card className="border-[#dbe5ef] bg-white">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[#013765]">Configuracion general</CardTitle>
                <CardDescription className="text-[#013765]/70">
                  Preferencias base del sistema que afectan el comportamiento global.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#013765]">Zona horaria</label>
                <Popover open={timezoneOpen} onOpenChange={setTimezoneOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={timezoneOpen}
                      className="w-full justify-between border-[#dbe5ef] text-sm font-normal text-[#013765] hover:bg-transparent"
                    >
                      <span className="truncate">
                        {timezoneOptions.find((option) => option.value === timezone)?.label ??
                          "Selecciona una zona horaria"}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                    <Command>
                      <CommandInput name="timezone-search" autoComplete="off" placeholder="Buscar zona horaria..." className="h-9" />
                      <CommandList>
                        <CommandEmpty>No se encontraron zonas horarias.</CommandEmpty>
                        <CommandGroup>
                          {timezoneOptions.map((option) => (
                            <CommandItem
                              key={option.value}
                              value={`${option.label} ${option.value}`}
                              onSelect={() => {
                                setTimezone(option.value)
                                setTimezoneOpen(false)
                              }}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  timezone === option.value ? "opacity-100" : "opacity-0",
                                )}
                              />
                              <span className="truncate">{option.label}</span>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <p className="text-xs text-[#013765]/60">
                  Define la referencia horaria usada en mensajes, turnos y automatizaciones.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#013765]">Idioma</label>
                <div className="rounded-xl border border-dashed border-[#013765]/20 bg-[#013765]/[0.03] px-4 py-3">
                  <p className="text-sm font-medium text-[#013765]">Español</p>
                  <p className="mt-1 text-xs text-[#013765]/65">
                    Es el unico idioma descargado y disponible en este momento.
                  </p>
                </div>
                <p className="text-xs text-[#013765]/60">
                  Marca el idioma principal para textos del sistema y experiencia del operador.
                </p>
              </div>
            </div>

            <SettingsGroup
              title="Panel de chats"
              description="Elegí qué canal queda seleccionado automáticamente al entrar al panel de mensajes."
            >
              <div className="max-w-md space-y-1.5">
                <label className="text-sm font-medium text-[#013765]">Filtro de canal predeterminado</label>
                <Select value={defaultChatChannelFilter} onValueChange={(value: "all" | "whatsapp" | "webchat") => setDefaultChatChannelFilter(value)}>
                  <SelectTrigger className="border-[#dbe5ef] text-sm text-[#013765]">
                    <SelectValue placeholder="Seleccioná un filtro" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Sin filtro (todos los canales)</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    <SelectItem value="webchat">Webchat</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-[#013765]/60">
                  Este filtro se activa al abrir el panel. Después podés cambiarlo desde los botones de canal.
                </p>
              </div>
            </SettingsGroup>

          </CardContent>
        </Card>
        ) : null}

        {activeSettingsSection === "bot" ? (
        <Card className="border-[#dbe5ef] bg-white">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[#013765]">Bot</CardTitle>
                <CardDescription className="text-[#013765]/70">
                  Configurá cuánto tiempo puede quedar pendiente una conversación antes de archivarse.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <SettingsGroup
              title="Comportamiento del bot"
              description="Definí cuándo debe cerrarse una conversación pendiente por inactividad."
            >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#013765]">Tiempo de inactividad (minutos)</label>
                <Input
                  type="number"
                  min={1}
                  max={10080}
                  value={inactivityTimeoutMinutes}
                  onChange={(e) => setInactivityTimeoutMinutes(e.target.value)}
                  placeholder="1440"
                />
                <p className="text-xs text-[#013765]/60">
                  Si el usuario deja el flujo a medias y supera este tiempo, el bot reinicia la conversacion.
                </p>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label className="text-sm font-medium text-[#013765]">Mensaje por inactividad</label>
                <Textarea
                  className="w-1/2"
                  rows={4}
                  value={inactivityTimeoutMessage}
                  onChange={(e) => setInactivityTimeoutMessage(e.target.value)}
                  placeholder="La conversacion se cerro por inactividad. Si queres continuar, escribinos nuevamente."
                />
                <p className="text-xs text-[#013765]/60">
                  Este texto se envia cuando el sistema detecta que el flujo pendiente vencio por inactividad.
                </p>
              </div>
            </div>
            </SettingsGroup>

            <SettingsGroup
              title="Aviso por falta de operadores"
              description="Qué se le dice al paciente que espera cuando no hay ningún operador disponible."
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">Minutos de espera antes de avisar</label>
                  <Input
                    type="number"
                    min={1}
                    max={120}
                    value={noOperatorsNoticeMinutes}
                    onChange={(e) => setNoOperatorsNoticeMinutes(e.target.value)}
                  />
                  <p className="text-xs text-[#013765]/60">
                    Si el paciente espera este tiempo y no hay operadores disponibles, recibe el aviso una sola vez (hasta 120 minutos).
                  </p>
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-sm font-medium text-[#013765]">Mensaje de aviso</label>
                  <Textarea
                    className="w-1/2"
                    rows={4}
                    value={noOperatorsMessage}
                    onChange={(e) => setNoOperatorsMessage(e.target.value)}
                  />
                  <p className="text-xs text-[#013765]/60">
                    Este texto se envía al paciente por el mismo canal en el que escribió.
                  </p>
                </div>
              </div>
            </SettingsGroup>

            <SettingsGroup
              title="Asignación a operadores"
              description="Configurá cómo se entregan los chats cuando el bot deriva la conversación a atención humana."
            >
              <div className="max-w-md space-y-1.5">
                <label className="text-sm font-medium text-[#013765]">Máximo de chats por operador</label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={maxAssignedChats}
                  onChange={(event) => setMaxAssignedChats(event.target.value)}
                  placeholder="5"
                />
                <p className="text-xs text-[#013765]/60">
                  La asignación automática sólo considera operadores que estén por debajo de este límite. Si todos lo alcanzan, el chat queda pendiente de asignación.
                </p>
              </div>
            </SettingsGroup>

          </CardContent>
        </Card>
        ) : null}

        {activeSettingsSection === "integrations" ? (
        <Card className="border-[#dbe5ef] bg-white">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[#013765]">Canales e integraciones</CardTitle>
                <CardDescription className="text-[#013765]/70">
                  Credenciales y parametros de los servicios externos conectados al sistema.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-8">
            <SettingsGroup
              title="WhatsApp"
              description="Credenciales, identificadores y requisitos necesarios para Meta Cloud API."
              action={<a
                  href="https://developers.facebook.com/apps/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#013765] hover:underline"
                >
                  Abrir Meta
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>}
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-sm font-medium text-[#013765]">System User Access Token</label>
                  </div>
                  <div className="flex gap-2">
                    <div className="relative min-w-0 flex-1">
                      <Input
                        type={showWhatsappToken ? "text" : "password"}
                        value={whatsappToken}
                        onChange={(e) => setWhatsappToken(e.target.value)}
                        placeholder={whatsappTokenConfigured ? "Configurado mediante variable de entorno" : "Token permanente de usuario del sistema"}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowWhatsappToken((current) => !current)}
                        className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#013765]"
                        aria-label={showWhatsappToken ? "Ocultar token" : "Mostrar token"}
                      >
                        {showWhatsappToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 shrink-0 rounded-md border-input text-[#013765]"
                      onClick={handlePasteWhatsappToken}
                    >
                      <ClipboardPaste className="h-4 w-4" />
                      Pegar
                    </Button>
                  </div>
                  <p className="text-xs text-[#013765]/60">
                    Debe incluir los permisos whatsapp_business_management y whatsapp_business_messaging.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">WABA ID</label>
                  <Input
                    value={whatsappWabaId}
                    onChange={(e) => setWhatsappWabaId(e.target.value.replace(/\D/g, ""))}
                    placeholder="ID de la cuenta de WhatsApp Business"
                  />
                  <p className="text-xs text-[#013765]/60">Necesario para sincronizar plantillas y suscripciones.</p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">Phone Number ID</label>
                  <Input
                    value={whatsappPhoneNumberId}
                    onChange={(e) => setWhatsappPhoneNumberId(e.target.value.replace(/\D/g, ""))}
                    placeholder="Ej: 123456789012345"
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-sm font-medium text-[#013765]">Webhook verify token</label>
                  <div className="relative">
                    <Input
                      type={showWhatsappVerifyToken ? "text" : "password"}
                      value={whatsappVerifyToken}
                      onChange={(e) => setWhatsappVerifyToken(e.target.value)}
                      placeholder={whatsappVerifyTokenConfigured ? "Configurado mediante variable de entorno" : "Token de verificación del webhook"}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowWhatsappVerifyToken((current) => !current)}
                      className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#013765]"
                      aria-label={showWhatsappVerifyToken ? "Ocultar verify token" : "Mostrar verify token"}
                    >
                      {showWhatsappVerifyToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </SettingsGroup>

            <SettingsGroup title="API intermedia (la que usa Autogestion)" description="Configuracion de la API intermedia utilizada por los nodos del bot.">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-sm font-medium text-[#013765]">Base URL</label>
                  <Input
                    value={alephooBaseUrl}
                    onChange={(e) => setAlephooBaseUrl(e.target.value)}
                    placeholder="Ej: http://172.22.118.103/apiturnos/public/api/v1"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">API key</label>
                  <div className="relative">
                    <Input
                      type={showApiTurnosKey ? "text" : "password"}
                      value={alephooApiKey}
                      onChange={(e) => setAlephooApiKey(e.target.value)}
                      placeholder="Clave de acceso a API Turnos"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiTurnosKey((current) => !current)}
                      className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#013765]"
                      aria-label={showApiTurnosKey ? "Ocultar API key" : "Mostrar API key"}
                    >
                      {showApiTurnosKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">Timeout (segundos)</label>
                  <Input
                    type="number"
                    min={1}
                    max={300}
                    value={alephooTimeout}
                    onChange={(e) => setAlephooTimeout(e.target.value)}
                    placeholder="30"
                  />
                </div>
              </div>
              <div className="mt-4 border-t border-[#dbe5ef] pt-4">
                <Button type="button" variant="outline" onClick={() => handleOpenIntegrationTest("api_turnos")} className="border-[#013765] text-[#013765] hover:bg-[#013765] hover:text-white">
                  Probar integracion
                </Button>
                {false && apiTurnosTestResult ? (
                  <div className="mt-3 overflow-hidden rounded-lg border border-[#dbe5ef]">
                    {(apiTurnosTestResult.results ?? []).map((result: any) => (
                      <div key={result.endpoint} className={cn("grid grid-cols-[24px_minmax(0,1fr)_70px] gap-2 border-b border-[#dbe5ef] px-3 py-3 text-xs last:border-b-0", result.ok ? "bg-emerald-50/40" : "bg-red-50/50")}>
                        {result.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-red-600" />}
                        <div><p className="font-semibold text-[#013765]">{result.method} {result.endpoint}</p><p>{result.message}</p></div>
                        <div className="text-right text-slate-500"><p>{result.status ?? "Sin HTTP"}</p><p>{result.duration_ms} ms</p></div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </SettingsGroup>

            <SettingsGroup title="Alephoo" description="Prueba del servicio de Alephoo consumido directamente por el sistema.">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-sm font-medium text-[#013765]">Base URL</label>
                  <Input value={alephooV3BaseUrl} onChange={(e) => setAlephooV3BaseUrl(e.target.value)} placeholder="https://universitario.alephoo.com/api/v3" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">Usuario</label>
                  <Input value={alephooV3Username} onChange={(e) => setAlephooV3Username(e.target.value)} placeholder="Usuario de Alephoo" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">Contraseña</label>
                  <div className="relative">
                    <Input type={showAlephooPassword ? "text" : "password"} value={alephooV3Password} onChange={(e) => setAlephooV3Password(e.target.value)} placeholder="Contraseña de Alephoo" className="pr-10" />
                    <button
                      type="button"
                      onClick={() => setShowAlephooPassword((current) => !current)}
                      className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#013765]"
                      aria-label={showAlephooPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    >
                      {showAlephooPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">Timeout (segundos)</label>
                  <Input type="number" min={1} max={300} value={alephooV3Timeout} onChange={(e) => setAlephooV3Timeout(e.target.value)} />
                </div>
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenIntegrationTest("alephoo")}
                    className="border-[#013765] text-[#013765] hover:bg-[#013765] hover:text-white"
                  >
                    Probar integracion
                  </Button>
                </div>

                {false && alephooTestResult ? (
                  <div className="mt-4 space-y-2">
                    {[["alephoo", "Alephoo"]].map(([integration, label]) => (
                      <div key={integration} className="overflow-hidden rounded-lg border border-[#dbe5ef]">
                        <div className="bg-[#013765]/[0.04] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[#013765]">
                          {label}
                        </div>
                        {(alephooTestResult.results ?? [])
                          .filter((result: any) => result.integration === integration)
                          .map((result: any) => (
                            <div
                              key={`${integration}-${result.method}-${result.endpoint}`}
                              className={cn(
                                "grid grid-cols-[24px_minmax(0,1fr)_70px] items-start gap-2 border-t border-[#dbe5ef] px-3 py-3 text-xs",
                                result.ok ? "bg-emerald-50/40" : "bg-red-50/50",
                              )}
                            >
                              {result.ok
                                ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" />
                                : <XCircle className="mt-0.5 h-4 w-4 text-red-600" />}
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#013765]">
                                  {result.method} {result.endpoint}
                                </p>
                                <p className={result.ok ? "text-emerald-700" : "text-red-700"}>{result.message}</p>
                              </div>
                              <div className="text-right text-slate-500">
                                <p className="font-medium">{result.status ?? "Sin HTTP"}</p>
                                <p>{result.duration_ms} ms</p>
                              </div>
                            </div>
                          ))}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </SettingsGroup>

            <SettingsGroup title="Autogestion" description="Configuracion de la API que determina especialidades, profesionales, obras sociales y planes habilitados.">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-sm font-medium text-[#013765]">Base URL</label>
                  <Input value={autogestionBaseUrl} onChange={(e) => setAutogestionBaseUrl(e.target.value)} placeholder="https://turnos.hospital.uncu.edu.ar/api/configuration" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">Token Bearer</label>
                  <div className="relative">
                    <Input type={showAutogestionToken ? "text" : "password"} value={autogestionToken} onChange={(e) => setAutogestionToken(e.target.value)} placeholder="Token de autogestion" className="pr-10" />
                    <button
                      type="button"
                      onClick={() => setShowAutogestionToken((current) => !current)}
                      className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#013765]"
                      aria-label={showAutogestionToken ? "Ocultar token" : "Mostrar token"}
                    >
                      {showAutogestionToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#013765]">Timeout (segundos)</label>
                  <Input type="number" min={1} max={300} value={autogestionTimeout} onChange={(e) => setAutogestionTimeout(e.target.value)} />
                </div>
              </div>
              <div className="mt-4 border-t border-[#dbe5ef] pt-4">
                <Button type="button" variant="outline" onClick={() => handleOpenIntegrationTest("autogestion")} className="border-[#013765] text-[#013765] hover:bg-[#013765] hover:text-white">
                  Probar integracion
                </Button>
                {false && autogestionTestResult ? (
                  <div className="mt-3 overflow-hidden rounded-lg border border-[#dbe5ef]">
                    {(autogestionTestResult.results ?? []).map((result: any) => (
                      <div key={result.endpoint} className={cn("grid grid-cols-[24px_minmax(0,1fr)_70px] gap-2 px-3 py-3 text-xs", result.ok ? "bg-emerald-50/40" : "bg-red-50/50")}>
                        {result.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-red-600" />}
                        <div><p className="font-semibold text-[#013765]">{result.method} {result.endpoint}</p><p>{result.message}</p></div>
                        <div className="text-right text-slate-500"><p>{result.status ?? "Sin HTTP"}</p><p>{result.duration_ms} ms</p></div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </SettingsGroup>

          </CardContent>
        </Card>
        ) : null}
      

      <Dialog open={pendingNavigation !== null} onOpenChange={(open) => { if (!open) setPendingNavigation(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tenés cambios sin guardar</DialogTitle>
            <DialogDescription>
              Si salís ahora, se perderán los cambios pendientes en la configuración.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingNavigation(null)}>Cancelar</Button>
            <Button
              type="button"
              className="bg-[#013765] text-white hover:bg-[#024a8a]"
              onClick={() => {
                const navigation = pendingNavigation
                setPendingNavigation(null)
                navigation?.()
              }}
            >
              Salir sin guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={integrationTestModalOpen} onOpenChange={setIntegrationTestModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Prueba de {integrationTestName}</DialogTitle>
            <DialogDescription>
              Comprobacion endpoint por endpoint con resultado y tiempo de respuesta.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {integrationTestResult ? (
              <>
              </>
            ) : null}

            {integrationTestItems.length > 0 ? (
                <div className="overflow-hidden rounded-xl border border-[#dbe5ef]">
                  {integrationTestItems.map((result: any, index: number) => (
                      <div
                        key={`${result.method}-${result.endpoint}-${index}`}
                        className={cn(
                          "grid grid-cols-[28px_minmax(0,1fr)_72px] items-start gap-3 border-b border-[#dbe5ef] px-4 py-3 text-sm last:border-b-0",
                          result.state === "success"
                            ? "bg-emerald-50/50"
                            : result.state === "error"
                              ? "bg-red-50/60"
                              : result.state === "testing"
                                ? "bg-blue-50/70"
                                : "bg-slate-50",
                        )}
                      >
                        {result.state === "testing"
                          ? <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-blue-600" />
                          : result.state === "success"
                            ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                            : result.state === "error"
                              ? <XCircle className="mt-0.5 h-5 w-5 text-red-600" />
                              : <div className="mt-1 h-3 w-3 rounded-full border-2 border-slate-300" />}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#013765]">
                            {result.method} {result.endpoint}
                          </p>
                          <p className={cn(
                            "mt-1 text-xs",
                            result.state === "success" ? "text-emerald-700" : result.state === "error" ? "text-red-700" : result.state === "testing" ? "text-blue-700" : "text-slate-500",
                          )}>
                            {result.state === "pending" ? "Pendiente" : result.state === "testing" ? "Probando ahora..." : result.message}
                          </p>
                        </div>
                        <div className="pt-0.5 text-right">
                          <p className="text-xs font-medium text-slate-500">
                            {result.duration_ms !== undefined ? `${result.duration_ms} ms` : "—"}
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIntegrationTestModalOpen(false)} disabled={integrationTestLoading}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingUserId ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
            <DialogDescription>
              {editingUserId ? "Actualiza sus datos y perfil operativo." : "La contraseña sera provisoria y debera cambiarla en el primer ingreso."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Nombre y apellido</label><Input value={userForm.name} onChange={(event) => setUserForm((form) => ({ ...form, name: event.target.value }))} /></div>
            <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Correo electronico</label><Input type="email" value={userForm.email} onChange={(event) => setUserForm((form) => ({ ...form, email: event.target.value }))} /></div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-[#013765]">Rol</label>
              <Select value={userForm.role_id} onValueChange={(value) => setUserForm((form) => ({ ...form, role_id: value }))} disabled={editingUserId === currentUserId}>
                <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{roles.map((role) => <SelectItem key={role.id} value={String(role.id)}>{role.name}</SelectItem>)}</SelectContent>
              </Select>
              {editingUserId === currentUserId ? <p className="text-xs text-slate-500">Tu propio rol no puede modificarse desde aqui.</p> : null}
            </div>
            {!editingUserId ? <>
              <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Contraseña provisoria</label><Input type="password" value={userForm.password} onChange={(event) => setUserForm((form) => ({ ...form, password: event.target.value }))} /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Confirmar contraseña</label><Input type="password" value={userForm.password_confirmation} onChange={(event) => setUserForm((form) => ({ ...form, password_confirmation: event.target.value }))} /></div>
            </> : null}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setUserDialogOpen(false)}>Cancelar</Button><Button className="bg-[#013765] text-white hover:bg-[#024a8a]" disabled={savingUser} onClick={handleSaveUser}>{savingUser ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Guardar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={passwordDialogUserId !== null} onOpenChange={(open) => { if (!open) setPasswordDialogUserId(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Asignar contraseña provisoria</DialogTitle><DialogDescription>Se cerraran las sesiones activas del usuario y debera cambiar esta contraseña al volver a ingresar.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Nueva contraseña</label><Input type="password" value={passwordForm.password} onChange={(event) => setPasswordForm((form) => ({ ...form, password: event.target.value }))} /></div>
            <div className="space-y-1.5"><label className="text-sm font-medium text-[#013765]">Confirmar contraseña</label><Input type="password" value={passwordForm.password_confirmation} onChange={(event) => setPasswordForm((form) => ({ ...form, password_confirmation: event.target.value }))} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setPasswordDialogUserId(null)}>Cancelar</Button><Button className="bg-[#013765] text-white hover:bg-[#024a8a]" disabled={savingUser} onClick={handleResetPassword}>{savingUser ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}Asignar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deactivationUserId !== null} onOpenChange={(open) => { if (!open && savingUserId === null) setDeactivationUserId(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-700">
              <UserX className="h-5 w-5" />
            </div>
            <DialogTitle>Dar de baja al usuario</DialogTitle>
            <DialogDescription>
              {(() => {
                const user = usersState.find((item) => item.id === deactivationUserId)
                return user ? `Vas a dar de baja a ${user.name} (${user.email}).` : "Vas a dar de baja a este usuario."
              })()}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Sus sesiones activas se cerrarán y no podrá volver a ingresar hasta que un administrador reactive la cuenta. El historial se conservará.
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={savingUserId !== null} onClick={() => setDeactivationUserId(null)}>Cancelar</Button>
            <Button
              className="bg-red-700 text-white hover:bg-red-800"
              disabled={savingUserId !== null}
              onClick={() => {
                const user = usersState.find((item) => item.id === deactivationUserId)
                if (user) void handleUserStatus(user)
              }}
            >
              {savingUserId !== null ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserX className="mr-2 h-4 w-4" />}
              Confirmar baja
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={exportDialogOpen} onOpenChange={setExportDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Exportar configuracion</DialogTitle>
            <DialogDescription>
              Esta exportacion genera un JSON listo para respaldar o mover la configuracion a otra instancia.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm text-slate-700">
            <div className="rounded-xl border border-[#dbe5ef] bg-slate-50 p-4">
              <p className="font-medium text-[#013765]">Incluye</p>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                <li>Configuracion global del sistema</li>
                <li>Flujos del bot y todos sus nodos</li>
              </ul>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-medium text-amber-900">No incluye</p>
              <ul className="mt-2 space-y-1 text-sm text-amber-800">
                <li>Usuarios, chats, mensajes, contactos y logs</li>
                <li>Historial de auditoria</li>
                <li>Estado de conversaciones activas</li>
              </ul>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setExportDialogOpen(false)}>
              Cancelar
            </Button>
            <Button className="bg-[#013765] text-white hover:bg-[#024a8a]" onClick={handleExportConfig} disabled={exportingConfig}>
              {exportingConfig ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Exportando...
                </>
              ) : (
                <>
                  <Download className="mr-2 h-4 w-4" />
                  Confirmar exportacion
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={importDialogOpen}
        onOpenChange={(open) => {
          setImportDialogOpen(open)
          if (!open) {
            setImportError("")
            setImportFile(null)
          }
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Importar configuracion</DialogTitle>
            <DialogDescription>
              Carga un JSON exportado desde este modulo para reaplicar configuracion global y flujos del bot.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm text-slate-700">
            <div className="rounded-xl border border-[#dbe5ef] bg-slate-50 p-4">
              <p className="font-medium text-[#013765]">Como funciona</p>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                <li>Sobrescribe configuraciones globales de configuracion</li>
                <li>Recrea los nodos de los flujos importados y recompone sus enlaces internos</li>
              </ul>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-medium text-amber-900">Importante</p>
              <p className="mt-2 text-sm text-amber-800">
                Si un flujo importado tiene el mismo nombre que uno existente, su estructura se reemplaza. Conviene hacerlo
                fuera de conversaciones activas.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-[#013765]">Archivo JSON exportado</label>
              <Input
                type="file"
                accept=".json,application/json"
                className="bg-white"
                onChange={(e) => {
                  setImportError("")
                  setImportFile(e.target.files?.[0] ?? null)
                }}
              />
              <p className="text-xs text-slate-500">
                Solo se admiten archivos generados por la opcion de exportacion de este panel.
              </p>
            </div>

            {importError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {importError}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setImportDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-[#013765] text-white hover:bg-[#024a8a]"
              onClick={handleImportConfig}
              disabled={importingConfig || !importFile}
            >
              {importingConfig ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Importando...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  Confirmar importacion
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
