// backend/src/routes/auth.ts
import { Router, Request, Response } from 'express';
import passport from 'passport';
import { register, login, restaurantLogin, getMe, logout } from '../controllers/auth.controller';
import { getSession } from '../utils/session';
import { AuthTokenPayload, createAuthToken } from '../utils/auth';

const router = Router();

// Local authentication routes
router.post('/register', register);
router.post('/login', login);

// Restaurant authentication route
router.post('/restaurant/login', restaurantLogin);

// Get current user
router.get('/me', getMe);

// Logout route
router.post('/logout', logout);

// Google OAuth routes
router.get(
  '/google',
  passport.authenticate('google', { scope: ['profile', 'email'] })
);

router.get(
  '/google/callback',
  passport.authenticate('google', {
    failureRedirect: process.env.FRONTEND_URL || 'http://localhost:5173'
  }),
  (req: Request, res: Response) => {
    const user = req.user as any;
    const frontendBase = process.env.FRONTEND_URL || 'http://localhost:5173';
    const redirectUrl = new URL(frontendBase);
    redirectUrl.searchParams.set('redirect', 'map');
    let token: string | null = null;

    if (user) {
      const session = getSession(req);
      const payload: AuthTokenPayload = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role || 'user',
        restaurant_id: user.restaurant_id
      };
      session.user = payload;
      token = createAuthToken(payload);
      redirectUrl.searchParams.set('token', token);

      if (req.session?.save) {
        req.session.save((err) => {
          if (err) {
            console.error('Failed to persist session after Google login', err);
          }
          res.redirect(redirectUrl.toString());
        });
        return;
      }
    }

    res.redirect(redirectUrl.toString());
  }
);

export default router;
