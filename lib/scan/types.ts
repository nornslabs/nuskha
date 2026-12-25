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
});

export type ScanWorkflowState = z.infer<typeof scanWorkflowStateSchema>;

export type ScanWorkflowRecord = {
  prescriptionId: string;
  state: ScanWorkflowState;
};

export type ScanResult = {
  id: string;
  conversationId?: string | null;
  secret?: string;
  status: Prescription['status'];
  notSurePrescription: boolean;
  firstPageOnly: boolean;
  partial: boolean;
  summary: string | null;
  medicines: Prescription['medicines'];
  timedOut: boolean;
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
