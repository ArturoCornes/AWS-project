import type { Request } from 'express';

export interface UserSessionData {
  id: number;
  email: string;
  name: string;
  role: string;
}

export interface RestaurantSessionData extends UserSessionData {
  restaurant_id?: number;
}

export type AppSession = NonNullable<Request['session']> & {
  user?: UserSessionData;
  restaurant?: RestaurantSessionData;
};

export const getSession = (req: Request): AppSession => {
  return req.session as AppSession;
};
