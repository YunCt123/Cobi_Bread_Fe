# Cobi Bread — Frontend

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)

Storefront and admin portal for **Cobi Bread**, a multi-branch bakery e-commerce platform. Built with Next.js (App Router) and TypeScript, deployed on Vercel.

- Live site: https://cobibreadfe.vercel.app/
- Backend API: [YunCt123/Cobi_Bread_Be](https://github.com/YunCt123/Cobi_Bread_Be) (NestJS, deployed on Render)

## Highlights

- **Storefront**: product catalog by category, branch-aware stock and nearest-branch selection, cart, checkout with COD / bank transfer / VNPAY, B2B wholesale quote requests (RFQ).
- **Admin portal**: revenue dashboard with charts, order management with realtime updates, FEFO inventory batches with expiry alerts, product/category/branch management, B2B RFQ pipeline, account & branch-manager management.
- **Manager portal**: branch-scoped orders and inventory for branch managers.
- Server-side pagination with selectable page size (5/10/20/50) across admin tables, table-only scrolling with fixed headers, modal scroll-lock.
- Bilingual UI (Vietnamese / English), responsive layout.
- Realtime order notifications via Socket.IO.

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS 4, Radix UI primitives, Lucide icons
- TanStack Query, Zustand
- Socket.IO client

## Getting started

```bash
npm install
npm run dev
```

The dev server runs at http://localhost:3000. Configure the API endpoint with `NEXT_PUBLIC_API_URL` in `.env.local` (defaults to the local backend on port 3001 in development).

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run the test suite |
