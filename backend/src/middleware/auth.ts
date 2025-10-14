import { Request, Response, NextFunction } from 'express';
import { getSession } from '../utils/session';

export const ensureAuthenticated = (req: Request, res: Response, next: NextFunction) => {
  const session = getSession(req);
  if (session.user || session.restaurant) {
    return next();
  }
  res.status(401).json({ error: 'No autenticado' });
};

export const ensureUser = (req: Request, res: Response, next: NextFunction) => {
  const session = getSession(req);
  if (session.user && session.user.role === 'user') {
    return next();
  }
  res.status(403).json({ error: 'Acceso denegado' });
};

export const ensureRestaurant = (req: Request, res: Response, next: NextFunction) => {
  const session = getSession(req);
  if (session.restaurant && session.restaurant.role === 'restaurant') {
    return next();
  }
  res.status(403).json({ error: 'Acceso denegado' });
};
