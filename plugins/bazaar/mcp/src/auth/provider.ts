import type { DashboardClient } from "../bazaar-client/dashboard.js";
import type { Me } from "../bazaar-client/types.js";

export interface AuthProvider {
  dashboard(): Promise<DashboardClient>;
  appSession(appId: string): Promise<{ token: string; dataUri: string }>;
  /** Drop the cached app token (call after the data API rejects it as expired); the next appSession re-authorizes. */
  invalidateAppSession(appId: string): Promise<void>;
  connect(): Promise<Me>;
  disconnect(): Promise<void>;
}
