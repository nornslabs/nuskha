export type CallTakenStatus = "yes" | "not_yet" | "stopped" | "unknown";

export type CallAttemptStatus = "placed" | "pending" | "connected" | "no_answer" | "busy" | "failed";

export type CallConsentRecord = {
  prescriptionId: string;
  patientPhoneEncrypted: string | null;
  patientConsented: boolean;
  familyPhoneEncrypted: string | null;
  familyConsented: boolean;
  /** Daily call times in "HH:MM" 24-hour local time (00:00-23:59). */
  dailyTimes: string[];
  /** Patient timezone offset in minutes from UTC (default 330 for IST). */
  timezoneOffsetMinutes: number;
  updatedAt: string;
};

export type CallAttemptRecord = {
  attemptId: string;
  prescriptionId: string;
  userId?: string | null;
  kind: "patient" | "family";
  webhookSecret: string;
  retryCount: number;
  status: CallAttemptStatus;
  duration?: number | null;
  transcript?: unknown;
  variables?: Record<string, unknown> | null;
  taken: CallTakenStatus | null;
  medicine: string | null;
  sideEffect: boolean;
  wantsCallback: boolean;
  familyAcknowledged?: boolean;
  needsWhatsapp?: boolean;
  scheduledFor: string | null;
  createdAt: string;
  processedAt: string | null;
};

export type DailyFamilyAlertKey = {
  prescriptionId: string;
  medicine: string;
  /** YYYY-MM-DD in patient's local time. */
  dayKey: string;
};

export type ReminderRecord = {
  id: string;
  userId: string;
  scanId: string;
  /** 24-hour "HH:MM" in `timezone`. */
  timeOfDay: string;
  timezone: string;
  days: number | null;
  endsAt: string | null;
  enabled: boolean;
  createdAt: string;
};
