import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthPayload { userId: string; tenantId: string; role: string; }

function cookieToken(header: string | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "mesg_token") return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : cookieToken(req.headers.cookie);
  if (!token) return res.status(401).json({ error: "Yetkisiz" });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as AuthPayload;
    (req as any).auth = payload;
    next();
  } catch {
    return res.status(401).json({ error: "Geçersiz token" });
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const auth = (req as any).auth as AuthPayload;
    if (!auth || !roles.includes(auth.role)) return res.status(403).json({ error: "Yetkiniz yok" });
    next();
  };
}
