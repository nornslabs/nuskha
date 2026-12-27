import { z } from "zod";
import type { Prescription } from '@/lib/records';
import { paperSchema } from './paper';
import type { ScanTurnRecord } from '@/lib/services/types';

export const scanWorkflowStateSchema = z.strictObject({
  firstPageOnly: z.boolean(),
  gateJobId: z.string().nullable(),
  readJobId: z.string().nullable(),
  gateRequestKey: z.string(),
  readRequestKey: z.string(),
  confirmedReadAnyway: z.boolean(),
  partial: z.boolean(),
  lastProgressAt: z.iso.datetime({ offset: true }),
  /** Read with the medicines. Scans made before this was kept have none. */
  paper: paperSchema.optional(),
  multiPage: z.boolean().optional(),
  pageGateJobs: z.record(z.string(), z.string()).optional(),
  pageReadJobs: z.record(z.string(), z.string()).optional(),
  currentReadPageIndex: z.number().int().nonnegative().nullable().optional(),
});

export type ScanPageStatus = "queued" | "classified" | "extracted" | "skipped" | "failed";

export type ScanPageRecord = {
  id: string;
  scanId: string;
  pageIndex: number;
  /** Null once the photo has been deleted. */
  imageUrl: string | null;
  imageHash: string;
  docType: string | null;
  classifyConfidence: number | null;
  classificationStatus: string | null;
  status: ScanPageStatus;
  extracted: unknown | null;
  annotations: unknown | null;
  error: string | null;
  createdAt: string;
};

export type ScanPageSummary = {
  page_index: number;
  status: ScanPageStatus;
  doc_type: string | null;
  error: string | null;
  not_sure?: boolean;
  photo_deleted?: boolean;
};

export type ScanWorkflowState = z.infer<typeof scanWorkflowStateSchema>;

export type ScanWorkflowRecord = {
  prescriptionId: string;
  state: ScanWorkflowState;
};

export type ScanResult = {
  id: string;
  scan_id?: string;
  conversationId?: string | null;
  /** Of an earlier scan of the same paper. */
  createdAt?: string;
  secret?: string;
  language?: Prescription['language'];
  status: Prescription['status'];
  notSurePrescription: boolean;
  firstPageOnly: boolean;
  partial: boolean;
  summary: string | null;
  medicines: Prescription['medicines'];
  timedOut: boolean;
  duplicate?: boolean;
  duplicates_removed?: number;
  pages?: ScanPageSummary[];
  turns?: ScanTurnRecord[];
  explanation?: {
    language: Prescription['language'];
    summary: string;
    safetyLine: string;
    medicines: Prescription['medicines'];
    notSurePrescription: boolean;
    partial: boolean;
  };
};

export type PreparedDocument = {
  data: Uint8Array<ArrayBuffer>;
  contentType: 'image/jpeg' | 'application/pdf';
  firstPageOnly: boolean;
};
