import type { Message, Prescription, SavedPrescription, ShareLink } from "@/lib/records";

/**
 * The three outside services the app depends on. Each later ticket adds the
 * operations it needs here, then to the real adapter and to the fake.
 */
export type Service = {
  /** Resolves if the service answers with our credentials, rejects if not. */
  ping(): Promise<void>;
};

export type DatabaseService = Service & {
  /**
   * Creates the prescription, or replaces it and its medicines in one step. Its
   * messages, creation time and secret hash stay as they were first saved.
   */
  savePrescription(prescription: Prescription): Promise<void>;
  findPrescription(id: string): Promise<SavedPrescription | null>;
  /** Rejects if there is no such prescription. */
  addMessage(prescriptionId: string, message: Message): Promise<void>;
  /** Rejects if the token is taken or there is no such prescription. */
  saveShareLink(link: ShareLink): Promise<void>;
  /** Returns expired links too: the caller decides what expiry means. */
  findShareLink(token: string): Promise<ShareLink | null>;
};

export type StoredFile = { body: ReadableStream<Uint8Array>; contentType: string };

/** Private files: nothing here has a public address, so the app serves them. */
export type StorageService = Service & {
  /** Replaces whatever was at the path. The file stays until it is deleted. */
  save(path: string, data: Uint8Array<ArrayBuffer>, contentType: string): Promise<void>;
  read(path: string): Promise<StoredFile | null>;
};

export type Services = {
  sarvam: Service;
  database: DatabaseService;
  storage: StorageService;
};

export type ServiceName = keyof Services;
