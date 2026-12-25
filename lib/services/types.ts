/**
 * The three outside services the app depends on. Each later ticket adds the
 * operations it needs here, then to the real adapter and to the fake.
 */
export type Service = {
  /** Resolves if the service answers with our credentials, rejects if not. */
  ping(): Promise<void>;
};

export type Services = {
  sarvam: Service;
  database: Service;
  storage: Service;
};

export type ServiceName = keyof Services;
