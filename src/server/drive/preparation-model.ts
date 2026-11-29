export type Preparation = {
  id: string; rootId: string; resourceKey: string | null; status: "active" | "paused" | "ready";
  createdAt: number; consentAttempted: boolean; connectionId: string | null;
};
