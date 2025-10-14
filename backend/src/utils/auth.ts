import { Request, Response, NextFunction } from 'express';
import { getSession } from './session';

export function ensureAuthenticated(req: Request, res: Response, next: NextFunction) {
  const session = getSession(req);
  if (session.restaurant || session.user) {
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized' });
}
