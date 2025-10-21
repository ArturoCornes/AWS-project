import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { db } from '../db';
import dotenv from 'dotenv';
dotenv.config();

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
const googleCallbackUrl = process.env.GOOGLE_CALLBACK_URL;

if (googleClientId && googleClientSecret && googleCallbackUrl) {
  passport.use(new GoogleStrategy(
    {
      clientID: googleClientId,
      clientSecret: googleClientSecret,
      callbackURL: googleCallbackUrl,
    },
    async (_accessToken: string, _refreshToken: string, profile: any, done: (err: any, user?: any) => void) => {
      const email = profile.emails?.[0].value;
      const googleId = profile.id;
      const name = profile.displayName || '';

      const { rows } = await db.query(
        `INSERT INTO users (google_id, email, name)
         VALUES ($1, $2, $3)
         ON CONFLICT (google_id)
         DO UPDATE SET
           email = EXCLUDED.email,
           name  = EXCLUDED.name
         RETURNING *`,
        [googleId, email, name]
      );

      return done(null, rows[0]);
    }
  ));
} else if (process.env.NODE_ENV !== 'production') {
  console.warn('Google OAuth strategy not initialized: missing GOOGLE_CLIENT_ID/SECRET/CALLBACK_URL');
}

passport.serializeUser((user: any, done: (err: any, id?: any) => void) =>
  done(null, user.id)
);

passport.deserializeUser(async (id: number, done: (err: any, user?: any) => void) => {
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [id]);
  done(null, rows[0]);
});
