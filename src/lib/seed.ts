import type { AppData, DayHours, ProtocolContent, ProtocolKind, Treatment } from "@/lib/types"
import { defaultTreatmentColor } from "@/lib/treatment-color"
import { defaultCancellationFeeText, protocolFieldsFromGlobal } from "@/lib/treatment-policy"
import { addDays, addMonths, ymd } from "@/lib/format"

function at(dayOffset: number, hours: number, minutes = 0) {
  const date = new Date()
  date.setDate(date.getDate() + dayOffset)
  date.setHours(hours, minutes, 0, 0)
  return date.toISOString()
}

function monthsAgo(months: number, hours: number) {
  const date = addMonths(new Date(), -months)
  date.setHours(hours, 0, 0, 0)
  return date.toISOString()
}

const hours: DayHours[] = [0, 1, 2, 3, 4, 5, 6].map((day) => {
  if (day === 6) return { day, closed: true, open: "09:00", close: "14:00" }
  if (day === 5) return { day, closed: false, open: "09:00", close: "14:00" }
  return { day, closed: false, open: "09:00", close: "19:00" }
})

export function createSeed(): AppData {
  const birthday = addDays(new Date(), 2)
  const birthdayValue = `1994-${String(birthday.getMonth() + 1).padStart(2, "0")}-${String(birthday.getDate()).padStart(2, "0")}`
  const now = new Date().toISOString()

  const data = {
    version: 4,
    activeThreadClientId: "c-ortal",
    sentReminderIds: [],
    sentBirthdayIds: [],
    sentRetentionIds: [],
    settings: {
      businessName: "סטודיו לין",
      tenantId: "clinic-lin",
      portfolioUrl: "",
      businessNumber: "",
      siteSlug: "clinic-lin",
      address: "",
      publicPhone: "",
      managerPhone: "",
      instagramUrl: "",
      tiktokUrl: "",
      coverUrl: "",
      logoUrl: "",
      clientReminderDaysBefore: 7,
      clientReminderHoursBeforeDay: 24,
      clientReminderHoursBefore: 2,
      aftercareHoursAfter: 0,
      sendHealingStages: true,
      sendAftercareMicro: true,
      staffNotifyOnBook: true,
      staffNotifyDayBefore: true,
      staffNotifyHoursBefore: 2,
      regularRetentionDays: 21,
      microRetentionMonths: 11,
      microGapDays: 30,
      birthdayLeadDays: 7,
      birthdayMessage:
        "מזל טוב! יש לך הטבת יום הולדת בסטודיו לין: 15% הנחה על עיצוב גבות או הרמת ריסים, למימוש עד סוף החודש. כתבי לנו ונשריין לך שעה.",
      hours,
      paymentProvider: "Cardcom",
      invoiceProvider: "Morning",
      socialProvider: "Zernio",
      apiPayment: "",
      apiInvoice: "",
      apiSocial: "",
      apiWhatsapp: "",
    },
    protocols: {
      screening: [
        { id: "q1", question: "האם את בהריון או מניקה?", blockingAnswer: "yes" },
        { id: "q2", question: "האם את נוטלת מדללי דם או אספירין באופן קבוע?", blockingAnswer: "yes" },
        { id: "q3", question: "האם יש דלקת, הרפס, פסוריאזיס או פצע פתוח באזור הגבות?", blockingAnswer: "yes" },
        { id: "q4", question: "האם את בכימותרפיה או הקרנות, או שחלפה פחות מחצי שנה מסיומם?", blockingAnswer: "yes" },
        { id: "q5", question: "האם יש סוכרת לא מאוזנת?", blockingAnswer: "yes" },
        { id: "q6", question: "האם ידועה אלרגיה לפיגמנט, לטקס או לחומרי הרדמה?", blockingAnswer: "yes" },
        { id: "q7", question: "האם את נוטלת רואקוטן, או שחלפו פחות מ-12 חודשים מסיום הנטילה?", blockingAnswer: "yes" },
      ],
      screeningStopMessage:
        "לפי התשובות, טיפול מיקרופיגמנטציה לא מתאים כרגע. כדאי להתייעץ עם רופא לפני קביעת תור. אם זו טעות, כתבי את שם הטיפול ונתחיל מחדש.",
      declarationIntro:
        "שלום,\nלצורך התאמת הטיפול ושמירה על בטיחותך, אנא השיבי האם אחד מהסעיפים הבאים רלוונטי עבורך:",
      declarationItems: [
        { id: "d-preg", text: "הריון או הנקה", blocking: true, keywords: "הריון, הנקה, מניקה" },
        { id: "d-sugar", text: "סוכרת", blocking: true, keywords: "סוכרת" },
        { id: "d-auto", text: "מחלות אוטואימוניות", blocking: true, keywords: "אוטואימונ" },
        { id: "d-blood", text: "נטילת תרופות לדילול דם", blocking: true, keywords: "דילול, מדלל, קרישה, אספירין" },
        { id: "d-allergy", text: "אלרגיות לתרופות, חומרי הרדמה או פיגמנטים", blocking: true, keywords: "אלרגי, אלרגיה" },
        { id: "d-keloid", text: "נטייה להצטלקות קלואידית", blocking: true, keywords: "קלואיד, הצטלקות" },
        { id: "d-skin", text: "מחלות עור פעילות באזור הטיפול (פסוריאזיס, אקזמה, דרמטיטיס וכדומה)", blocking: true, keywords: "פסוריאזיס, אקזמה, דרמטיטיס" },
        { id: "d-wound", text: "פצעים, גירויים, דלקות או זיהומים באזור הגבות", blocking: true, keywords: "פצע, גירוי, דלקת, זיהום" },
        { id: "d-acc", text: "טיפול ברואקוטן במהלך 12 החודשים האחרונים", blocking: true, keywords: "רואקוטן, אקוטן" },
        { id: "d-onco", text: "טיפולים אונקולוגיים (כימותרפיה/הקרנות)", blocking: true, keywords: "כימותרפיה, הקרנות, אונקולוג" },
        { id: "d-epi", text: "אפילפסיה", blocking: true, keywords: "אפילפס" },
        { id: "d-heart", text: "מחלות לב או מצבים רפואיים משמעותיים אחרים", blocking: true, keywords: "מחלת לב, מחלות לב, בעיות לב" },
        { id: "d-inject", text: "בוטוקס, חומצה היאלורונית או טיפולים אסתטיים באזור הטיפול במהלך 4 השבועות האחרונים", blocking: true, keywords: "בוטוקס, היאלורונ" },
      ],
      healingStages:
        "שלבי ההחלמה ב-30 הימים הקרובים ✨\n\nיום 1: הגבות נראות מלאות, מדויקות ומרשימות במיוחד.\n\nימים 2–4: הפיגמנט מתחמצן והגבות נראות כהות ועבות יותר מהתוצאה הסופית – זה זמני לחלוטין.\n\nימים 4–10: העור מתחדש ומתקלף (עלול להיראות מעט לא אחיד). אין לגרד או לקלף כדי לא לפגוע בפיגמנט.\n\nימים 10–21: שכבת העור החדשה מכסה את הצבע והגבות נראות בהירות מאוד – הפיגמנט מתחת לעור ויעלה בהדרגה.\n\nימים 21–30: הצבע מתייצב בגוון הטבעי והרך שלו (כ-50%–70% מהעוצמה ביום הראשון).\n\nבעוד כחודש ניפגש לטיפול השני (הטאץ'-אפ) לחיזוק, דיוק וקיבוע התוצאה המושלמת.",
      aftercareMicro:
        "לאחר טיפול מיקרובליידינג-\n• אין לשפשף את הגבות בזמן תהליך ההחלמה! שפשוף המקום עלול לגרום לצבע להימרח מתחת לעור ולנזק לא רצוי!\n• אין לקלף או לגרד את הגבה בשום מקרה. במידה והגבות מגרדות, יש למרוח משחת בפנטן פלוס במשך שבוע, פעם ביום למרוח שכבה דקה על הגבות באמצעות קיסם אוזניים.\n• יש לשמור על סטריליות באזור הגבות, במקרה של הצטברות אבק/ לכלוך על האזור - יש להרטיב צמר גפן ומים פושרים ובטפיחות להסיר את הלכלוך.\n• אין להשתמש בתכשירים קוסמטיים- קרמים/איפור/מסיר איפור, באזור הגבות בזמן תהליך ההחלמה (כ-10 ימים).\n• אין להרטיב ולשפשף את הגבות בסבון במשך שבוע לפחות- לאחר שבוע לשטוף כרגיל עם סבון.\n• יש להימנע מלעשות כל פעילות ספורטיבית שעלולה לגרום לזיעה באזור הטיפול למשך שבוע.\n• אין להיחשף לשמש במשך שבועיים לפחות.\n\nהצבע לאחר החלמה יורד ב40-50% ומתבהר.\nבטיפול השני מחזקים את הצבע. במידה ומתפתחת רגישות יוצאת דופן לאחר כמה ימים מומלץ לפנות לרופא.\nאחרי הטיפול השני יש לשמור על ההנחיות.\nתוצאה סופית רק לאחר חודשיים מהטיפול השני.",
      aftercareRegular:
        "הנחיות קצרות אחרי הטיפול:\n• אחרי הרמת ריסים לא להרטיב את הריסים 24 שעות.\n• לא להיכנס לסאונה באותו יום.\nנשמח לראות אותך שוב.",
    } as ProtocolContent,
    treatments: [
      { id: "t-micro", name: "מיקרובליידינג", price: 1400, durationMin: 90, newClientPrice: 1800, newClientDurationMin: 150, bufferMin: 20, depositAmount: 200, noShowFee: 400, cancellationWindowHours: 72, cancellationFeeText: defaultCancellationFeeText(72, 400), requiresHealthDeclaration: true, depositOnlyHours: 3, returningWithinMonths: 12, newClientAfterMonths: 14, protocol: "micropigmentation", touchupGapDays: 30, retentionDays: 21, retentionMonths: 11, sendHealingStages: true, sendAftercare: true, active: true },
      { id: "t-combo", name: "שיטה משולבת", price: 1600, durationMin: 120, newClientPrice: 2000, newClientDurationMin: 180, bufferMin: 20, depositAmount: 200, noShowFee: 400, cancellationWindowHours: 72, cancellationFeeText: defaultCancellationFeeText(72, 400), requiresHealthDeclaration: true, depositOnlyHours: 3, returningWithinMonths: 12, newClientAfterMonths: 14, protocol: "micropigmentation", touchupGapDays: 30, retentionDays: 21, retentionMonths: 11, sendHealingStages: true, sendAftercare: true, active: true },
      { id: "t-powder", name: "פודרה", price: 1400, durationMin: 90, newClientPrice: 1700, newClientDurationMin: 150, bufferMin: 20, depositAmount: 200, noShowFee: 400, cancellationWindowHours: 72, cancellationFeeText: defaultCancellationFeeText(72, 400), requiresHealthDeclaration: true, depositOnlyHours: 3, returningWithinMonths: 12, newClientAfterMonths: 14, protocol: "micropigmentation", touchupGapDays: 30, retentionDays: 21, retentionMonths: 11, sendHealingStages: true, sendAftercare: true, active: true },
      { id: "t-brows", name: "עיצוב גבות", price: 90, durationMin: 30, newClientPrice: 120, newClientDurationMin: 40, bufferMin: 10, depositAmount: 50, noShowFee: 90, cancellationWindowHours: 24, cancellationFeeText: defaultCancellationFeeText(24, 90), requiresHealthDeclaration: false, depositOnlyHours: 3, returningWithinMonths: 3, newClientAfterMonths: 6, protocol: "regular", touchupGapDays: 30, retentionDays: 21, retentionMonths: 11, sendHealingStages: false, sendAftercare: true, active: true },
      { id: "t-lash", name: "הרמת ריסים", price: 180, durationMin: 45, newClientPrice: 220, newClientDurationMin: 60, bufferMin: 15, depositAmount: 50, noShowFee: 180, cancellationWindowHours: 24, cancellationFeeText: defaultCancellationFeeText(24, 180), requiresHealthDeclaration: false, depositOnlyHours: 3, returningWithinMonths: 3, newClientAfterMonths: 6, protocol: "regular", touchupGapDays: 30, retentionDays: 21, retentionMonths: 11, sendHealingStages: false, sendAftercare: true, active: true },
    ],
    members: [
      { id: "m-lin", name: "לין", role: "admin" },
      { id: "m-noa", name: "נועה ברק", role: "cosmetician" },
      { id: "m-maya", name: "מאיה כהן", role: "cosmetician" },
    ],
    staff: [
      { id: "s-noa", name: "חדר 1", memberId: "m-noa", treatmentIds: ["t-micro", "t-combo", "t-powder"] },
      { id: "s-noa-2", name: "חדר 2", memberId: "m-noa", treatmentIds: ["t-micro", "t-combo", "t-powder"] },
      { id: "s-maya", name: "עמדת ריסים", memberId: "m-maya", treatmentIds: ["t-brows", "t-lash"] },
    ],
    clients: [
      { id: "c-dana", name: "דנה לוי", phone: "052-1111111", notes: "פנייה חדשה מהוואטסאפ." },
      { id: "c-shira", name: "שירה אביב", phone: "052-2222222", birthDate: "1996-03-18", notes: "טיפול ראשון לפני עשרה ימים. טאץ׳-אפ חסום עד שיעבור חודש." },
      { id: "c-yael", name: "יעל מזרחי", phone: "053-3333333", birthDate: "1992-04-12", notes: "עבר חודש מהטיפול הראשון. אפשר לקבוע טאץ׳-אפ, עם הצהרת בריאות חדשה." },
      { id: "c-roni", name: "רוני חדד", phone: "054-4444444", birthDate: "1988-09-02", notes: "טיפול שני לפני 11 חודשים. מגיעה תזכורת חידוש שנתי." },
      { id: "c-michal", name: "מיכל אדרי", phone: "050-5555555", birthDate: "1998-01-20", notes: "עיצוב גבות לפני 18 יום. תזכורת שימור בעוד כשלושה ימים." },
      { id: "c-hila", name: "הילה שמש", phone: "052-6666666", notes: "תור ראשון מחר. הגבה אושרה, המקדמה עדיין לא שולמה וההצהרה פתוחה." },
      { id: "c-tamar", name: "תמר גולן", phone: "058-7777777", birthDate: "1995-07-01", notes: "" },
      { id: "c-adi", name: "עדי פרץ", phone: "052-8888888", birthDate: birthdayValue, notes: "יום הולדת השבוע. התשלום מלא, החשבונית עדיין לא הופקה." },
      { id: "c-ortal", name: "אורטל ביטון", phone: "053-9999999", notes: "ממתינה לאישור תמונת גבות." },
      { id: "c-lia", name: "ליה ממן", phone: "054-1010101", birthDate: "1999-11-11", notes: "" },
      { id: "c-liora", name: "ליאורה דהן", phone: "052-1212121", birthDate: "1991-06-06", notes: "טיפול פודרה היום, במקביל להרמת ריסים ביומן השני." },
    ],
    appointments: [
      appt("a-roni-1", "c-roni", "s-noa", "t-micro", monthsAgo(12, 10), "completed", 1, 1800, true, true, true, "INV-1008"),
      appt("a-roni-2", "c-roni", "s-noa", "t-micro", monthsAgo(11, 11), "completed", 2, 1800, true, true, true, "INV-1014"),
      appt("a-shira", "c-shira", "s-noa", "t-micro", at(-10, 12), "completed", 1, 1800, true, true, true, "INV-1033"),
      appt("a-yael", "c-yael", "s-noa", "t-combo", at(-45, 9), "completed", 1, 2000, true, true, true, "INV-1028"),
      appt("a-michal", "c-michal", "s-maya", "t-brows", at(-18, 17), "completed", 1, 120, true, true, true, "INV-1036"),
      appt("a-liora", "c-liora", "s-noa", "t-powder", at(0, 10), "reserved", 1, 1700, true, false, false),
      appt("a-tamar", "c-tamar", "s-maya", "t-lash", at(0, 10), "reserved", 1, 220, false, false, false),
      appt("a-adi", "c-adi", "s-maya", "t-brows", at(0, 16), "completed", 1, 120, true, true, false),
      appt("a-hila", "c-hila", "s-noa", "t-micro", at(1, 11), "reserved", 1, 1800, false, false, false),
      appt("a-lia", "c-lia", "s-maya", "t-lash", at(1, 11), "reserved", 1, 220, true, false, false),
    ],
    media: [
      { id: "m1", clientId: "c-yael", appointmentId: "a-yael", kind: "image", phase: "before", label: "לפני", tone: 0, inPortfolio: false, portfolioTitle: "לפני" },
      { id: "m2", clientId: "c-yael", appointmentId: "a-yael", kind: "image", phase: "after", label: "אחרי", tone: 1, inPortfolio: true, portfolioTitle: "שיטה משולבת אחרי" },
      { id: "m3", clientId: "c-roni", appointmentId: "a-roni-2", kind: "image", phase: "after", label: "אחרי חיזוק", tone: 2, inPortfolio: true, portfolioTitle: "מיקרובליידינג אחרי" },
      { id: "m4", clientId: "c-roni", appointmentId: "a-roni-2", kind: "video", phase: "after", label: "סרטון החלמה", tone: 3, inPortfolio: false, portfolioTitle: "" },
      { id: "m5", clientId: "c-liora", kind: "image", phase: "before", label: "לפני פודרה", tone: 4, inPortfolio: false, portfolioTitle: "לפני פודרה" },
      { id: "m6", clientId: "c-ortal", kind: "image", phase: "brow", label: "גבות ללא איפור", tone: 5, inPortfolio: false, portfolioTitle: "גבות ללא איפור" },
    ],
    declarations: [
      {
        id: "dec-yael",
        clientId: "c-yael",
        appointmentId: "a-yael",
        fullName: "יעל מזרחי",
        phone: "053-3333333",
        birthDate: "1992-04-12",
        answers: [
          { id: "d1", question: "הפרטים שמסרתי נכונים ומלאים.", value: "yes" },
          { id: "d2", question: "עדכנתי על הריון, הנקה, תרופות ומחלות רקע.", value: "yes" },
          { id: "d3", question: "ידוע לי שתוצאת הפיגמנטציה תלויה בסוג העור ובהקפדה על הוראות הריפוי.", value: "yes" },
          { id: "d4", question: "אני מסכימה לביצוע הטיפול לאחר שהוסבר לי אופיו.", value: "yes" },
        ],
        notes: "",
        signature: "",
        signedAt: at(-46, 18),
      },
    ],
    reviews: [
      { id: "rv-ortal", clientId: "c-ortal", status: "pending", createdAt: now, tone: 5 },
      { id: "rv-hila", clientId: "c-hila", status: "approved", createdAt: at(-1, 15), tone: 2 },
    ],
    posts: [
      {
        id: "post-1",
        clientId: "c-roni",
        mediaId: "m4",
        caption: "חידוש עדין אחרי שנה. סרטון קצר מהסטודיו.",
        platforms: ["tiktok", "instagram"],
        createdAt: at(-20, 12),
      },
    ],
    threads: [
      {
        clientId: "c-dana",
        step: "idle",
        screeningIndex: 0,
        messages: [
          {
            id: "msg-dana",
            role: "bot",
            text: "היי, כאן סטודיו לין. אפשר לשאול מה המחיר, או לכתוב את שם הטיפול שתרצי לקבוע.",
            at: now,
          },
        ],
      },
      {
        clientId: "c-ortal",
        step: "await_manager",
        screeningIndex: 7,
        treatmentId: "t-micro",
        messages: [
          {
            id: "msg-ortal-1",
            role: "client",
            text: "היי, אני רוצה מיקרובליידינג",
            at: at(0, 9),
          },
          {
            id: "msg-ortal-2",
            role: "bot",
            text: "עברת את שאלון האיסורים. שלחי בבקשה תמונה ברורה של הגבות, בלי איפור.",
            at: at(0, 9, 2),
          },
          {
            id: "msg-ortal-3",
            role: "client",
            text: "שולחת תמונה",
            at: at(0, 9, 4),
          },
          {
            id: "msg-ortal-4",
            role: "bot",
            text: "התמונה התקבלה ונשלחה למנהלת לאישור. נחזור אלייך ברגע שיהיה מענה.",
            at: at(0, 9, 4),
          },
        ],
      },
    ],
    managerMessages: [],
    alerts: [
      {
        id: "al-brow",
        kind: "brow",
        title: "בקשה לאישור גבה",
        body: "אורטל ביטון שלחה תמונת גבות ללא איפור לפני מיקרובליידינג.",
        at: now,
        clientId: "c-ortal",
        reviewId: "rv-ortal",
      },
      {
        id: "al-hila",
        kind: "appointment",
        title: "תור שנקבע",
        body: "הילה שמש · מיקרובליידינג · מחר ב־11:00 · נועה ברק. המקדמה עדיין לא שולמה.",
        at: at(-1, 16),
        clientId: "c-hila",
        appointmentId: "a-hila",
      },
    ],
  }
  return {
    ...data,
    treatments: data.treatments.map((item): Treatment => ({
      ...item,
      protocol: item.protocol as ProtocolKind,
      ...protocolFieldsFromGlobal(item.protocol as ProtocolKind, data.protocols),
      color: defaultTreatmentColor(item.id),
    })),
  } as AppData
}

function appt(
  id: string,
  clientId: string,
  staffId: string,
  treatmentId: string,
  start: string,
  status: AppData["appointments"][number]["status"],
  seriesIndex: number,
  price: number,
  depositPaid: boolean,
  balancePaid: boolean,
  invoiceIssued: boolean,
  invoiceNumber?: string,
): AppData["appointments"][number] {
  return {
    id,
    clientId,
    staffId,
    treatmentId,
    start,
    status,
    seriesIndex,
    price,
    depositDue: 150,
    depositPaid,
    balancePaid,
    invoiceIssued,
    invoiceNumber,
    durationMin: id === "a-hila" || id === "a-liora" ? 150 : 90,
    bufferMin: 15,
    standing: id === "a-hila" || id === "a-liora" || id === "a-tamar" ? "new" : "returning",
  }
}

export const DEMO_TODAY = ymd(new Date())
