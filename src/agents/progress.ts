// The progress events live in src/shared/progress.ts (the page reads them too); the
// agents code imports them from here.

export type {
  AgentRole,
  LoggedProgress,
  ProgressEvent,
} from "../shared/progress.js";
import type { ProgressEvent } from "../shared/progress.js";

export type ProgressListener = (event: ProgressEvent) => void;
