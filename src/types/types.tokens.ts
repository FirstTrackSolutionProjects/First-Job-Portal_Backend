import type { UserRole } from "./constant.types.js";

export interface tokenPayload {
    userId: number | string;
    email: string;
    role: UserRole;
    sessionId: string;
}

export interface AuthenticatedUser {
    userId: string;
    email: string;
    role: UserRole;
}

declare global {
    namespace Express {
        interface Locals {
            authUser: AuthenticatedUser;
        }
    }
}