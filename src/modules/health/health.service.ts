import { VERSION_API } from "../../lib/version.js";
import * as healthModel from "./health.model.js";

export async function estado() {
  const baseOk = await healthModel.baseResponde();
  return {
    status: "ok" as const,
    version: VERSION_API,
    timestamp: new Date().toISOString(),
    database: baseOk ? ("ok" as const) : ("error" as const),
  };
}
