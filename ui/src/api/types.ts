import type { components } from "./schema";

type Schemas = components["schemas"];
export type PlatformView = Schemas["PlatformView"];
export type ServiceView = Schemas["ServiceView"];
export type ServiceStatus = ServiceView["status"];
export type ConnectionInfo = Schemas["ConnectionInfo"];
export type Activity = Schemas["Activity"];
