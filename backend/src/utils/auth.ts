import { Request, Response, NextFunction } from 'express';
import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import { getSession } from './session';

export interface AuthTokenPayload extends JwtPayload {
  id: number;
  email: string;
  name: string;
  role: string;
  restaurant_id?: number;
}

const getJwtSecret = () => process.env.JWT_SECRET || '73aacc7a-9603-4e93-94b8-b91b19f06397';

export const TOKEN_EXPIRATION = process.env.JWT_EXPIRES_IN || '7d';

export const createAuthToken = (payload: AuthTokenPayload) => {
  const options: SignOptions = {};
  if (TOKEN_EXPIRATION) {
    options.expiresIn = TOKEN_EXPIRATION as SignOptions['expiresIn'];
  }
  return jwt.sign(payload, getJwtSecret(), options);
};

const attachAuthUser = (req: Request, payload: AuthTokenPayload) => {
  (req as any).authUser = payload;
};

export const extractAuthUser = (req: Request): AuthTokenPayload | null => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    try {
      const decoded = jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
      attachAuthUser(req, decoded);
      return decoded;
    } catch (error) {
      console.warn('Failed to verify bearer token', error);
      return null;
    }
  }

  const session = getSession(req);
  if (session.user) {
    const payload: AuthTokenPayload = {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role
    };
    attachAuthUser(req, payload);
    return payload;
  }

  if (session.restaurant) {
    const payload: AuthTokenPayload = {
      id: session.restaurant.id,
      email: session.restaurant.email,
      name: session.restaurant.name,
      role: session.restaurant.role,
      restaurant_id: session.restaurant.restaurant_id
    };
    attachAuthUser(req, payload);
    return payload;
  }

  if (typeof req.isAuthenticated === 'function' && req.isAuthenticated()) {
    const passportUser = req.user as any;
    if (passportUser) {
      const payload: AuthTokenPayload = {
        id: passportUser.id,
        email: passportUser.email,
        name: passportUser.name,
        role: passportUser.role || 'user',
        restaurant_id: passportUser.restaurant_id
      };
      attachAuthUser(req, payload);
      return payload;
    }
  }

  return null;
};

export function ensureAuthenticated(req: Request, res: Response, next: NextFunction) {
  const payload = extractAuthUser(req);
  if (payload) {
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized' });
}
