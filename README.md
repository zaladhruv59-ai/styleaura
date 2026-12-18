# AETHERIA — 3D Shopping Universe

AETHERIA is a full-stack 3D affiliate product discovery platform showcasing curated products from **Meesho**, **Amazon**, and **Flipkart** inside interactive Three.js environments, backed by Firebase Firestore, Firebase Authentication, persistent media storage, and a zero-code Admin Panel.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, React Router, Framer Motion, GSAP, Three.js (`ShowroomCanvas`, `Product3DShowcase`, procedural studio staging & lighting).
- **Backend & Server (`server.ts`)**: Express server with Vite middleware in development and static serving in production on port `3000`. Provides authenticated media upload (`POST /api/upload`, `DELETE /api/upload`), `/robots.txt`, `/sitemap.xml`, and `/api/health`.
- **Database & Auth**: Firebase Authentication + Cloud Firestore (`firebase-applet-config.json`) with deployed security rules (`firestore.rules`).
- **Media Persistence**: Browser-resized WebP/JPEG uploads + 480px thumbnails stored in Firebase Storage (`products/`, `product-gallery/`, `banners/`, `categories/`, `collections/`) with authenticated Express `/uploads/` persistence fallback.

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` (runtime secret if AI routes are added)
- `APP_URL` (public base URL used for sitemaps and canonical links)

## Administrator Access Setup

Admin privileges are strictly enforced server-side and in `firestore.rules`:

1. Sign in via **Continue with Google** using the bootstrap admin email (`zaladhruv59@gmail.com`) or create an `/admins/{uid}` document in Firestore for additional admin UIDs.
2. Once signed in as Admin, open `/admin` to seed the starter catalog into Firestore, upload product photography, configure categories/3D environments, manage banners and collections, inspect user accounts, review outbound affiliate click analytics, and update site-wide settings.
3. Optional: If you want Email/Password login in addition to Google Sign-In, enable the **Email/Password** provider under **Firebase Console > Authentication > Sign-in method**.

## Local Verification & Build

```bash
npm install
npx tsx --test src/utils/catalog.test.ts
npm run lint
npm run build
npm run start
```
