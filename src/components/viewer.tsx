"use client";

import { createContext, useContext, type ReactNode } from "react";
import { can, type Actor, type Permission } from "@/lib/permissions";

const ViewerContext = createContext<Actor | null>(null);

export function ViewerProvider({ actor, children }: { actor: Actor | null; children: ReactNode }) {
  return <ViewerContext.Provider value={actor}>{children}</ViewerContext.Provider>;
}

export function useViewer(): Actor | null {
  return useContext(ViewerContext);
}

/** UI-only check to hide buttons; the server re-checks every action. */
export function useCan(permission: Permission, campId?: string | null): boolean {
  return can(useContext(ViewerContext), permission, campId);
}
