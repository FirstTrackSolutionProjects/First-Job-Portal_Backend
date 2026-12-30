import JWT from "jsonwebtoken";
import type { tokenPayload } from "../types/types.tokens.js";
import { ACCESS_TOKEN_TTL_SECONDS } from "../types/constant.types.js";

const generateTokens = (payload: tokenPayload) => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error("JWT_SECRET is not configured");
    }
    return JWT.sign(
        { email: payload.email, role: payload.role, sid: payload.sessionId },
        secret,
        { subject: String(payload.userId), expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );
};

export default generateTokens;