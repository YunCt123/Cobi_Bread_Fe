import React from 'react';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { TrafficTracker } from '@/components/storefront/TrafficTracker';
import { LocationPromptBanner } from '@/components/storefront/LocationPromptBanner';
import { LocationBranchModal } from '@/components/storefront/LocationBranchModal';
import { StorefrontAiChatWidget } from '@/components/storefront/StorefrontAiChatWidget';

export default function StorefrontLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#FAF7F2]">
      <TrafficTracker />
      <Header />
      <LocationPromptBanner />
      <LocationBranchModal />
      <main className="flex-1 flex flex-col min-w-0">{children}</main>
      <Footer />
      <StorefrontAiChatWidget />
    </div>
  );
}
