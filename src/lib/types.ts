export type ProtocolKind = "micropigmentation" | "regular"

export type Treatment = {
  id: string
  name: string
  price: number
  durationMin: number
  newClientPrice: number
  newClientDurationMin: number
  bufferMin: number
  depositAmount: number
  noShowFee: number
  cancellationWindowHours: number
  cancellationFeeText: string
  requiresHealthDeclaration: boolean
  depositOnlyHours: number
  returningWithinMonths: number
  newClientAfterMonths: number
  protocol: ProtocolKind
  color: string
  touchupGapDays: number
  retentionDays: number
  retentionMonths: number
  sendHealingStages: boolean
  sendAftercare: boolean
  screening: ScreeningQuestion[]
  screeningStopMessage: string
  declarationIntro: string
  declarationClosing: string
  declarationItems: DeclarationItem[]
  healingMessage: string
  aftercareMessage: string
  active: boolean
}

export type Member = {
  id: string
  name: string
  role: "admin" | "cosmetician"
  phone?: string
}

export type Staff = {
  id: string
  name: string
  memberId: string
  treatmentIds: string[]
}

export type Client = {
  id: string
  name: string
  phone: string
  birthDate?: string
  notes: string
}

export type AppointmentStatus =
  | "pending_declaration"
  | "reserved"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "no_show"

export type ClientStanding = "new" | "returning"

export type PaymentMethod = "cash" | "bit" | "paybox" | "wire" | "credit"

export type AppointmentReceipt = {
  kind: "deposit" | "balance"
  amount: number
  method: PaymentMethod
  documentIndex: number | null
  linkToOriginal: string
}

export type Appointment = {
  id: string
  clientId: string
  staffId: string
  treatmentId: string
  start: string
  status: AppointmentStatus
  seriesIndex: number
  standing: ClientStanding
  durationMin: number
  bufferMin: number
  price: number
  depositDue: number
  depositPaid: boolean
  balancePaid: boolean
  depositPaymentMethod?: PaymentMethod
  balancePaymentMethod?: PaymentMethod
  receipts?: AppointmentReceipt[]
  invoiceIssued: boolean
  invoiceNumber?: string
  source?: "whatsapp" | "desk"
}

export type MediaItem = {
  id: string
  clientId: string
  appointmentId?: string
  kind: "image" | "video"
  phase: "before" | "after" | "brow" | "other"
  label: string
  tone: number
  src?: string
  treatmentId?: string
  inPortfolio: boolean
  portfolioTitle: string
}

export type Declaration = {
  id: string
  clientId: string
  appointmentId?: string
  fullName: string
  phone: string
  birthDate: string
  answers: { id: string; question: string; value: "yes" | "no" }[]
  notes: string
  signature: string
  signedAt: string
}

export type BrowReview = {
  id: string
  clientId: string
  status: "pending" | "approved" | "rejected" | "handoff"
  createdAt: string
  tone: number
}

export type SocialPlatform = "instagram" | "facebook" | "tiktok"

export type SocialPost = {
  id: string
  clientId: string
  mediaId: string
  caption: string
  platforms: SocialPlatform[]
  createdAt: string
}

export type ChatButton = {
  id: string
  label: string
  href?: string
  used?: boolean
}

export type ChatMessage = {
  id: string
  role: "client" | "bot"
  text: string
  at: string
  buttons?: ChatButton[]
  reviewId?: string
}

export type BotStep =
  | "idle"
  | "choose_treatment"
  | "screening"
  | "await_photo"
  | "await_manager"
  | "choose_day"
  | "choose_slot"
  | "await_declaration"
  | "booked"
  | "stopped"

export type Thread = {
  clientId: string
  step: BotStep
  screeningIndex: number
  treatmentId?: string
  day?: string
  pendingAppointmentId?: string
  healthNotes?: string
  messages: ChatMessage[]
}

export type ManagerAlert = {
  id: string
  kind: "brow" | "appointment" | "reminder" | "cancel" | "health"
  title: string
  body: string
  at: string
  clientId?: string
  reviewId?: string
  appointmentId?: string
  href?: string
  resolved?: boolean
}

export type DayHours = {
  day: number
  closed: boolean
  open: string
  close: string
}

export type Settings = {
  businessName: string
  tenantId: string
  portfolioUrl: string
  businessNumber: string
  siteSlug: string
  address: string
  bitUrl: string
  publicPhone: string
  managerPhone: string
  instagramUrl: string
  tiktokUrl: string
  coverUrl: string
  logoUrl: string
  clientReminderDaysBefore: number
  clientReminderHoursBeforeDay: number
  clientReminderHoursBefore: number
  aftercareHoursAfter: number
  sendHealingStages: boolean
  sendAftercareMicro: boolean
  staffNotifyOnBook: boolean
  staffNotifyDayBefore: boolean
  staffNotifyHoursBefore: number
  regularRetentionDays: number
  microRetentionMonths: number
  microGapDays: number
  birthdayLeadDays: number
  birthdayMessage: string
  hours: DayHours[]
  paymentProvider: string
  invoiceProvider: string
  socialProvider: string
  apiPayment: string
  apiInvoice: string
  apiSocial: string
  apiWhatsapp: string
}

export type ScreeningQuestion = {
  id: string
  question: string
  blockingAnswer: "yes" | "no"
}

export type DeclarationItem = {
  id: string
  text: string
  blocking: boolean
  keywords: string
}

export type ProtocolContent = {
  screening: ScreeningQuestion[]
  screeningStopMessage: string
  declarationIntro: string
  declarationClosing: string
  declarationItems: { id: string; text: string; blocking: boolean; keywords: string }[]
  healingStages: string
  aftercareMicro: string
  aftercareRegular: string
}

export type AppData = {
  version: number
  settings: Settings
  protocols: ProtocolContent
  treatments: Treatment[]
  members: Member[]
  staff: Staff[]
  clients: Client[]
  appointments: Appointment[]
  media: MediaItem[]
  declarations: Declaration[]
  reviews: BrowReview[]
  posts: SocialPost[]
  threads: Thread[]
  managerMessages: ChatMessage[]
  alerts: ManagerAlert[]
  sentReminderIds: string[]
  sentBirthdayIds: string[]
  sentRetentionIds: string[]
  activeThreadClientId: string
}

export type BookInput = {
  clientId: string
  treatmentId: string
  staffId: string
  start: string
}
